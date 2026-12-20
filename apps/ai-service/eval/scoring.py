"""GP-7 aggregate metrics. Only fixed label vocabularies and validated regions leave memory."""

import math
import re
import unicodedata
from collections import Counter
from dataclasses import dataclass
from statistics import NormalDist
from typing import Any

from training.labels import SEVERITY_LABELS as LEVELS
from training.labels import TYPE_LABELS as TYPES


@dataclass(frozen=True, repr=False)
class Sample:
    region: str
    type_gold: str
    type_pred: str | None
    severity_gold: str
    severity_pred: str | None
    span_gold: str | None
    span_pred: str | None


def tokens(text: str, *, fold: bool = False) -> list[str]:
    """Match the frozen B3 textnorm.py. Extra folding is for duplicate checks only."""
    text = unicodedata.normalize("NFC", text)
    text = re.sub(r"[ؐ-ًؚ-ٰٟۖ-ۭ]", "", text).replace("ـ", "")
    text = text.translate(str.maketrans("أإآٱ٠١٢٣٤٥٦٧٨٩", "اااا0123456789"))
    if fold:
        text = text.translate(str.maketrans("ةىؤئ", "هيوي"))
    return re.sub(r"[^\w\s]", " ", text).lower().split()


def ratio(a: int, b: int) -> float | None:
    return a / b if b else None


def wilson(hits: int, n: int) -> list[float]:
    if not 0 <= hits <= n or n <= 0:
        raise ValueError("invalid interval counts")
    z = NormalDist().inv_cdf(0.975)
    p = hits / n
    mid = p + z * z / (2 * n)
    delta = z * math.sqrt((p * (1 - p) + z * z / (4 * n)) / n)
    scale = 1 + z * z / n
    return [max(0, (mid - delta) / scale), min(1, (mid + delta) / scale)]


def type_pass(correct: int, hits: list[int]) -> bool:
    return correct >= 510 and len(hits) == 12 and min(hits) >= 27


def kappa(pairs: list[tuple[int, int]]) -> float | None:
    # The scale factor 1/9 cancels between observed and expected squared error.
    left = Counter(y for y, _ in pairs)
    right = Counter(p for _, p in pairs)
    expected = sum(n * m * (y - p) ** 2 for y, n in left.items() for p, m in right.items())
    observed = sum((y - p) ** 2 for y, p in pairs)
    return 1 - observed * len(pairs) / expected if expected else None


Pair = tuple[str | None, str | None]


def abstention(pairs: list[Pair]) -> dict[str, Any]:
    shown = sum(p is not None for _, p in pairs)
    labelled = sum(y is not None for y, _ in pairs)
    correct = sum(y == p and p is not None for y, p in pairs)
    missed = sum(y is not None and p is None for y, p in pairs)
    null = len(pairs) - shown
    return {
        "total": len(pairs),
        "shown": shown,
        "labelled": labelled,
        "labelled_shown": labelled - missed,
        "coverage": ratio(shown, len(pairs)),
        "labelled_coverage": ratio(labelled - missed, labelled),
        "correct_shown": correct,
        "selective_accuracy": ratio(correct, shown),
        "false_abstention_rate": ratio(missed, labelled),
        "abstention_precision": ratio(null - missed, null),
    }


def classification(pairs: list[Pair], labels: tuple[str, ...], macro: int) -> dict[str, Any]:
    counts = Counter(pairs)
    hits = sum(counts[c, c] for c in labels)
    per_class: dict[str, dict[str, Any]] = {}
    for c in labels:
        tp = counts[c, c]
        n = sum(y == c for y, _ in pairs)
        predicted = sum(p == c for _, p in pairs)
        per_class[c] = {
            "support": n,
            "hits": tp,
            "predicted": predicted,
            "precision": ratio(tp, predicted),
            "recall": ratio(tp, n),
            "f1": ratio(2 * tp, n + predicted),
            "recall_ci95": wilson(tp, n) if n else None,
        }
    return {
        "n": len(pairs),
        "correct": hits,
        "accuracy": ratio(hits, len(pairs)),
        "accuracy_ci95": wilson(hits, len(pairs)) if pairs else None,
        "labels": labels,
        "per_class": per_class,
        "confusion": [[counts[c, d] for d in labels] for c in labels],
        "macro_f1": sum(per_class[c]["f1"] or 0 for c in labels[:macro]) / macro,
    }


def critical_stats(pairs: list[Pair]) -> dict[str, Any]:
    gold = [p for y, p in pairs if y == "critical"]
    hit = gold.count("critical")
    null = gold.count(None)
    under = len(gold) - hit - null
    false = sum(y != "critical" and p == "critical" for y, p in pairs)
    return {
        "total": len(gold),
        "detected": hit,
        "under": under,
        "null": null,
        "under_rate": ratio(under, len(gold)),
        "miss_rate": ratio(under + null, len(gold)),
        "false_alerts": false,
        "precision": ratio(hit, hit + false),
        "recall": ratio(hit, len(gold)),
    }


def severity(pairs: list[Pair]) -> dict[str, Any]:
    valid = [(y, p) for y, p in pairs if y is not None]
    ordinal = [(LEVELS.index(y), LEVELS.index(p)) for y, p in valid if p is not None]
    under = sum(p < y for y, p in ordinal)
    return {
        **classification([(y, p) for y, p in valid], LEVELS, 4),
        "null_by_level": [valid.count((level, None)) for level in LEVELS],
        "returned": len(ordinal),
        "critical": critical_stats([(y, p) for y, p in valid]),
        "under": under,
        "under_rate": ratio(under, len(valid)),
        "under_rate_returned": ratio(under, len(ordinal)),
        "mae": ratio(sum(abs(y - p) for y, p in ordinal), len(ordinal)),
        "qwk": kappa(ordinal),
    }


def locations(pairs: list[Pair], gazetteer: set[str]) -> dict[str, Any]:
    matches = predicted = expected = present = known = 0
    for y, p in pairs:
        a = Counter(tokens(y or ""))
        b = Counter(tokens(p or ""))
        matches += (a & b).total()
        predicted += b.total()
        expected += a.total()
        present += bool(y and p)
        known += bool(p and " ".join(tokens(p)) in gazetteer)
    given = sum(bool(y) for y, _ in pairs)
    shown = sum(bool(p) for _, p in pairs)
    exact = sum(y == p for y, p in pairs)
    return {
        "exact": exact,
        "accuracy": ratio(exact, len(pairs)),
        "token_matches": matches,
        "predicted_tokens": predicted,
        "gold_tokens": expected,
        "token_precision": ratio(matches, predicted),
        "token_recall": ratio(matches, expected),
        "token_f1": ratio(2 * matches, predicted + expected),
        "presence_precision": ratio(present, shown),
        "presence_recall": ratio(present, given),
        "gazetteer_hits": known,
        "gazetteer_rate": ratio(known, shown),
    }


def aggregate(rows: list[Sample], gazetteer: set[str]) -> dict[str, Any]:
    types: list[Pair] = [(r.type_gold, r.type_pred or "no_type") for r in rows]
    t = classification(types, TYPES, 12)
    t["balanced_accuracy"] = sum(v["recall"] or 0 for v in t["per_class"].values()) / 13
    regions = {}
    for key in sorted({r.region for r in rows}):
        group = [r for r in rows if r.region == key]
        hits = sum(r.type_gold == (r.type_pred or "no_type") for r in group)
        regions[key] = {
            "correct": hits,
            "n": len(group),
            "accuracy": hits / len(group),
            "ci95": wilson(hits, len(group)),
        }
    sev: list[Pair] = [
        (None if r.severity_gold == "insufficient" else r.severity_gold, r.severity_pred)
        for r in rows
    ]
    spans: list[Pair] = [(r.span_gold, r.span_pred) for r in rows]
    s = severity(sev)
    loc = locations(spans, gazetteer)
    c = s["critical"]
    passed = {
        "type_i1": len(rows) == 600
        and type_pass(t["correct"], [t["per_class"][k]["hits"] for k in TYPES[:-1]]),
        "severity_qwk": s["qwk"] is not None and s["qwk"] >= 0.70,
        "critical_under": c["total"] > 0 and c["under"] * 10 <= c["total"],
        "location_token_f1": loc["token_f1"] is not None and loc["token_f1"] >= 0.75,
    }
    return {
        "type": t,
        "governorates": regions,
        "severity": s,
        "location": loc,
        "pass": passed,
        "abstention": {
            "type": abstention(
                [
                    (None if y == "no_type" else y, r.type_pred)
                    for (y, _), r in zip(types, rows, strict=True)
                ]
            ),
            "severity": abstention(sev),
            "location": abstention(spans),
        },
    }
