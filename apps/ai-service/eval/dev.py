"""Offline S8b dev calibration and eligibility checks [FR-016, NFR-005]."""

import argparse
import hashlib
import json
import math
import shutil
import tempfile
from pathlib import Path
from typing import Any

from app.services.incident_onnx import REQUIRED, RUNTIME_REVISIONS, OnnxIncidentExtractor
from app.services.interfaces import Thresholds
from app.services.registry import load_manifest
from training.build_notebook import CANDIDATES
from training.labels import IGNORE, SEVERITY_LABELS, SPAN_TAGS, TYPE_LABELS, severity_id, type_id
from training.manifest import FROZEN


def digest(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def verify_export_files(folder: Path, files: dict[str, str]) -> None:
    for name, expected in files.items():
        path = (folder / name).resolve()
        if not path.is_relative_to(folder.resolve()):
            raise ValueError("File outside export")
        if not path.is_file() or digest(path) != expected:
            raise ValueError("Invalid export checksum")
    if not (REQUIRED - {"calibration.json"}).issubset(files):
        raise ValueError("Incomplete export")
    labels = json.loads((folder / "labels.json").read_text(encoding="utf8"))
    if labels != {
        "type": list(TYPE_LABELS),
        "severity": list(SEVERITY_LABELS),
        "span": list(SPAN_TAGS),
    }:
        raise ValueError("Unexpected label ordering")


def read_dev(root: Path) -> list[dict[str, Any]]:
    content = (root / "dev" / "kept.jsonl").read_bytes()
    if hashlib.sha256(content).hexdigest() != FROZEN["dev"]:
        raise ValueError("Expected frozen dev split")
    return [json.loads(line) for line in content.splitlines() if line.strip()]


def verify_run(run: dict[str, Any], export: dict[str, Any]) -> None:
    cfg = run["config"]
    repo = cfg["model_name_or_path"]
    if repo not in RUNTIME_REVISIONS or RUNTIME_REVISIONS[repo] != cfg["model_revision"]:
        raise ValueError("Model revision is not eligible for the service")
    if (
        run["run_id"] != cfg["run_id"]
        or run["run_id"] != export["run_id"]
        or export["source_model"] != repo
        or run["finished_step"] != run["total_steps"]
        or run["total_steps"] <= 0
        or run["train_rows"] != 3000
        or run["dev_rows"] != 500
        or run["train_truncated"] != 0
        or run["dev_truncated"] != 0
        or {k: v["sha256"] for k, v in run["data"].items()} != FROZEN
    ):
        raise ValueError("Invalid training provenance")
    parity = export["parity"]
    best = max(run["history"], key=lambda row: row["type_macro_f1"])
    if (
        parity["passed"] is not True
        or parity["rows"] != 500
        or parity["type_argmax_agreement"] != 1
        or parity["severity_argmax_agreement"] != 1
        or parity["span_token_agreement"] != 1
        or best["step"] != export["best_step"]
        or best["type_macro_f1"] != run["best_type_macro_f1"]
        or any(not 0 <= parity["max_abs_diff"][k] <= 1e-3 for k in ("type", "severity", "span"))
        or export["dev_metrics"]["type_macro_f1"] != run["best_type_macro_f1"]
    ):
        raise ValueError("Invalid export or parity")


def macro_f1(gold: list[int], pred: list[int], classes: int) -> float:
    scores = []
    for label in range(classes):
        hits = sum(g == p == label for g, p in zip(gold, pred, strict=True))
        scores.append(2 * hits / max(1, gold.count(label) + pred.count(label)))
    return sum(scores) / classes


def measure(folder: Path, rows: list[dict[str, Any]], length: int) -> dict[str, Any]:
    """Run unpadded dev inference with the actual service tokenizer. No message leaves memory."""
    import numpy as np

    engine = OnnxIncidentExtractor(
        folder,
        "dev",
        Thresholds(type=0.6, severity=0.5),
        {
            "aggregation": "mean_logits",
            "type_temperature": 1,
            "severity_temperature": 1,
            "max_len": length,
        },
    )
    types, levels, lengths = [], [], []
    for row in rows:
        encoding = engine.tokenizer.encode(row["text"])
        if encoding.overflowing:
            raise ValueError("Expected single-window dev rows")
        lengths.append(len(encoding.ids))
        t, s = engine.session.run(
            ["type_logits", "severity_logits"],
            {
                "input_ids": np.array([encoding.ids], dtype=np.int64),
                "attention_mask": np.array([encoding.attention_mask], dtype=np.int64),
            },
        )
        types.append(t[0].tolist())
        levels.append(s[0].tolist())
    actual = [type_id(r["type"]) for r in rows]
    severity = [severity_id(r.get("severity"), r["type"]) for r in rows]
    decisions = [v.index(max(v)) for v in types]
    null = type_id("no_type")
    return {
        "type": calibrate(types, actual, 0.60, null_id=null),
        "severity": calibrate(
            levels, severity, 0.50, blocked={i for i, k in enumerate(decisions) if k == null}
        ),
        "dev_rows": len(rows),
        "max_tokens": max(lengths),
        "tokens_per_char": sum(lengths) / sum(len(r["text"]) for r in rows),
        "macro_f1_12": macro_f1(actual, decisions, 12),
        "macro_f1_13": macro_f1(actual, decisions, 13),
    }


def calibrate(
    logits: list[list[float]],
    gold: list[int],
    start: float,
    *,
    null_id: int | None = None,
    blocked: set[int] | None = None,
) -> dict[str, Any]:
    """Fit temperature by NLL, then maximize correct minus wrong on a 5-point grid.

    Each wrong suggestion costs one correct suggestion. Abstaining scores zero.
    Ties prefer coverage and proximity to the S8 initial threshold.
    """
    pairs = [(row, g) for row, g in zip(logits, gold, strict=True) if g != IGNORE]
    if not pairs or any(not row or not all(map(math.isfinite, row)) for row in logits):
        raise ValueError("Missing or non-finite dev predictions")

    def nll(t: float) -> float:
        total = 0.0
        for row, g in pairs:
            peak = max(row)
            total += math.log(sum(math.exp((v - peak) / t) for v in row)) + (peak - row[g]) / t
        return total / len(pairs)

    temp = min((i / 20 for i in range(5, 101)), key=nll)
    observations = []
    for i, (row, g) in enumerate(zip(logits, gold, strict=True)):
        peak = max(row)
        pred = row.index(peak)
        if g == IGNORE or pred == null_id or (blocked and i in blocked):
            continue
        prob = 1 / sum(math.exp((v - peak) / temp) for v in row)
        observations.append((prob, pred != g))
    curve = []
    for i in range(0, 101, 5):
        accepted = [wrong for p, wrong in observations if p >= i / 100]
        curve.append({"threshold": i / 100, "accepted": len(accepted), "errors": sum(accepted)})
    selected = max(
        curve,
        key=lambda p: (
            p["accepted"] - 2 * p["errors"],
            p["accepted"],
            -abs(p["threshold"] - start),
        ),
    )
    return {
        "temperature": temp,
        "labelled": len(pairs),
        "nll_before": nll(1),
        "nll_after": nll(temp),
        "selected": selected,
        "curve": curve,
    }


def write_json(path: Path, data: dict[str, Any]) -> None:
    path.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n", encoding="utf-8")


def prepare(folder: Path, run_file: Path, data: Path, models: Path) -> Path:
    run = json.loads(run_file.read_text(encoding="utf8"))
    export = json.loads((folder / "manifest.json").read_text(encoding="utf8"))
    verify_run(run, export)
    verify_export_files(folder, export["sha256"])
    repo = export["source_model"]
    name, _, revision, license_id = next(entry for entry in CANDIDATES if entry[1] == repo)
    version = f"s8b-{name}-v1-dev"
    parent = models.resolve() / "nlp"
    target = parent / f"istigaba-incident@{version}"
    if target.exists():
        raise FileExistsError(target)
    if run["run_id"] != f"s8b-{name}-v1" or revision != run["config"]["model_revision"]:
        raise ValueError("Unexpected candidate")
    length = run["config"]["max_len"]
    report = measure(folder, read_dev(data), length)
    if not math.isclose(report["macro_f1_13"], run["best_type_macro_f1"], abs_tol=1e-8):
        raise ValueError("Local dev score differs from the selected checkpoint")
    parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=parent) as tmp:
        stage = Path(tmp) / "bundle"
        (stage / "tokenizer").mkdir(parents=True)
        for path in REQUIRED - {"calibration.json"}:
            shutil.copyfile(folder / path, stage / path)
            if digest(stage / path) != export["sha256"][path]:
                raise ValueError("Staged asset checksum mismatch")
        write_json(
            stage / "calibration.json",
            {
                "aggregation": "mean_logits",
                "max_len": length,
                "type_temperature": report["type"]["temperature"],
                "severity_temperature": report["severity"]["temperature"],
            },
        )
        write_json(stage / "dev.json", report)
        write_json(
            stage / "manifest.json",
            {
                "name": "istigaba-incident",
                "version": version,
                "dataset_version": "syr-synth-v1",
                "source": {"repo": repo, "revision": revision, "license": license_id},
                "run_id": run["run_id"],
                "best_step": export["best_step"],
                "data_hashes": FROZEN,
                "parity": export["parity"],
                "status": "dev-only",
                "thresholds": {h: report[h]["selected"]["threshold"] for h in ("type", "severity")},
                "files": {p: digest(stage / p) for p in sorted(REQUIRED | {"dev.json"})},
            },
        )
        load_manifest(stage)
        stage.rename(target)
    return target


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("export", "run_file", "data_root", "models_root"):
        parser.add_argument(arg, type=Path)
    args = parser.parse_args()
    prepare(args.export, args.run_file, args.data_root, args.models_root)
