"""B7 shared-encoder inference. Load only a calibrated local service bundle."""

import json
import math
import re
from pathlib import Path
from typing import Any

from app.core.config import Settings
from app.schemas.ai import IncidentSlug, Severity
from app.services.interfaces import Extraction, IncidentExtractor, InferenceError, Thresholds
from app.services.registry import load_manifest
from app.services.unavailable import UnavailableExtractor

TYPES = [s.value for s in IncidentSlug] + ["no_type"]
LEVELS = [s.value for s in Severity]
TOKENIZER = "tokenizer/tokenizer.json"
REQUIRED = {"model.onnx", TOKENIZER, "labels.json", "calibration.json"}
RUNTIME_REVISIONS = {
    "CAMeL-Lab/bert-base-arabic-camelbert-mix": "c0404c182edd81ebeda5340198fd0202fd308d57",
    "CAMeL-Lab/bert-base-arabic-camelbert-da": "2c78fb2a77a4f5ce4421ad84b9a2300b613a24e3",
    "FacebookAI/xlm-roberta-base": "e73636d4f797dec63c3081bb6ed5c7b0bb3f2089",
}


def _classify(
    rows: list[list[float]], labels: list[str], temperature: float
) -> tuple[str, float, list[float]]:
    if not rows or any(len(row) != len(labels) for row in rows):
        raise InferenceError
    logits = [sum(column) / len(rows) / temperature for column in zip(*rows, strict=True)]
    if not all(map(math.isfinite, logits)):
        raise InferenceError
    best = max(logits)
    weights = [math.exp(v - best) for v in logits]
    total = sum(weights)
    return labels[logits.index(best)], 1 / total, [w / total for w in weights]


def _location(text: str, tags: list[tuple[int, int, int]]) -> str | None:
    start = end = None
    for left, right, tag in tags:
        if left == right:
            continue
        if start is None:
            if tag == 1:
                start, end = left, right
        elif tag == 2:
            end = right
        else:
            break
    if start is None or end is None:
        return None
    value = text[start:end].strip()
    return value if 0 < len(value) <= 255 else None


def decode(
    text: str,
    version: str,
    temperatures: tuple[float, float],
    heads: tuple[list[list[float]], list[list[float]]],
    tags: list[tuple[int, int, int]],
) -> Extraction:
    types, levels = heads
    label, p_type, _ = _classify(types, TYPES, temperatures[0])
    level, p_level, probabilities = _classify(levels, LEVELS, temperatures[1])
    no_type = label == "no_type"
    critical = probabilities[LEVELS.index("critical")]
    lower = max(probabilities[LEVELS.index(k)] for k in ("low", "medium"))
    return Extraction(
        None if no_type else label,
        p_type,
        None if no_type else level,
        0.0 if no_type else p_level,
        _location(text, tags),
        version,
        critical if not no_type and level == "high" and critical > lower else None,
    )


class OnnxIncidentExtractor:
    def __init__(
        self, path: Path, version: str, thresholds: Thresholds, calibration: dict[str, Any]
    ):
        import onnxruntime as ort  # noqa: PLC0415 - optional inference environment
        from tokenizers import Tokenizer  # noqa: PLC0415 - optional inference environment

        self.version = version
        self.thresholds = thresholds
        self.temperatures = (
            float(calibration["type_temperature"]),
            float(calibration["severity_temperature"]),
        )
        if not all(math.isfinite(t) and t > 0 for t in self.temperatures):
            raise ValueError("Invalid calibration")
        length = calibration["max_len"]
        if length not in (32, 128, 256) or calibration["aggregation"] != "mean_logits":
            raise ValueError("Unsupported inference configuration")
        self.tokenizer = Tokenizer.from_file(str(path / TOKENIZER))
        self.tokenizer.no_padding()
        payload = length - self.tokenizer.num_special_tokens_to_add(False)
        self.tokenizer.enable_truncation(max_length=length, stride=payload // 4)
        self.session = ort.InferenceSession(
            str(path / "model.onnx"), providers=["CPUExecutionProvider"]
        )

    def _windows(self, text: str) -> list[Any]:
        first = self.tokenizer.encode(text)
        return [first, *first.overflowing]

    def window_count(self, text: str) -> int:
        return len(self._windows(text))

    def extract(self, text: str) -> Extraction:
        import numpy as np  # noqa: PLC0415 - optional inference environment

        types, levels = [], []
        tags: list[tuple[int, int, int]] = []
        covered = 0
        for window in self._windows(text):
            inputs = {
                "input_ids": np.array([window.ids], dtype=np.int64),
                "attention_mask": np.array([window.attention_mask], dtype=np.int64),
            }
            t, s, bio = self.session.run(["type_logits", "severity_logits", "span_logits"], inputs)
            if not np.isfinite(bio).all() or bio.shape != (1, len(window.ids), 3):
                raise InferenceError
            types.append(t[0].tolist())
            levels.append(s[0].tolist())
            # Keep each source token once, even for spans crossing the overlap.
            for (left, right), tag in zip(window.offsets, bio[0].argmax(-1).tolist(), strict=True):
                if right > covered:
                    tags.append((left, right, tag))
                    covered = right
        return decode(text, self.version, self.temperatures, (types, levels), tags)


def _read(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def load_extractor(settings: Settings) -> IncidentExtractor:
    version = settings.model_version
    if (
        not settings.extraction_enabled
        or settings.models_dir is None
        or version == "unset"
        or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._+-]{0,100}", version)
    ):
        return UnavailableExtractor()
    path = settings.models_dir / "nlp" / f"istigaba-incident@{version}"
    try:
        manifest = load_manifest(path)
        thresholds = manifest.thresholds
        if (
            not REQUIRED.issubset(manifest.files)
            or RUNTIME_REVISIONS.get(manifest.source_repo) != manifest.source_revision
            or thresholds is None
            or manifest.version != version
            or manifest.dataset_version != "syr-synth-v1"
            or not 0 <= thresholds.type <= 1
            or not 0 <= thresholds.severity <= 1
            or _read(path / "labels.json")
            != {"type": TYPES, "severity": LEVELS, "span": ["O", "B", "I"]}
        ):
            return UnavailableExtractor()
        return OnnxIncidentExtractor(path, version, thresholds, _read(path / "calibration.json"))
    except Exception:
        return UnavailableExtractor()
