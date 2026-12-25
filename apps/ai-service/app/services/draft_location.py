"""Validate draft suggestions outside the immutable GP-7 classifier."""

import unicodedata
from dataclasses import dataclass, replace

from app.services.incident_onnx import OnnxIncidentExtractor
from app.services.interfaces import Extraction, IncidentExtractor, InferenceError, Thresholds

Tag = tuple[int, int, int]


def _word_char(char: str) -> bool:
    return char.isalnum() or char == "_" or unicodedata.category(char).startswith("M")


def _whole(text: str, start: int, end: int) -> bool:
    return (
        0 <= start < end <= len(text)
        and (start == 0 or not _word_char(text[start - 1]))
        and (end == len(text) or not _word_char(text[end]))
    )


def _span_tags(model: IncidentExtractor, text: str) -> list[Tag]:
    """The frozen decoder exposes only its first span. Bound recovery to one window."""
    if not isinstance(model, OnnxIncidentExtractor):
        return []
    import numpy as np  # noqa: PLC0415 - optional inference environment

    window = model.tokenizer.encode(text)
    if window.overflowing:
        return []
    inputs = {
        "input_ids": np.array([window.ids], dtype=np.int64),
        "attention_mask": np.array([window.attention_mask], dtype=np.int64),
    }
    (bio,) = model.session.run(["span_logits"], inputs)
    if bio.shape != (1, len(window.ids), 3) or not np.isfinite(bio).all():
        raise InferenceError
    return [
        (left, right, label)
        for (left, right), label in zip(window.offsets, bio[0].argmax(-1).tolist(), strict=True)
        if left < right
    ]


def _recover(text: str, tags: list[Tag]) -> str | None:
    # After a malformed B fragment the real location can start with orphan I tags.
    # Keep contiguous runs only. Never infer a missing word from the surrounding text.
    runs: list[tuple[int, int]] = []
    active = False
    for left, right, label in tags:
        if left == right or (not runs and label != 1):
            continue
        if label == 2 and active:
            runs[-1] = (runs[-1][0], right)
        elif label:
            runs.append((left, right))
        active = label != 0
    candidates = {text[start:end] for start, end in runs if _whole(text, start, end)}
    if len(candidates) != 1:
        return None
    value = candidates.pop()
    return value if len(value) <= 255 and any(c.isalnum() for c in value) else None


@dataclass(frozen=True)
class DraftExtractor:
    model: IncidentExtractor

    @property
    def thresholds(self) -> Thresholds:
        return self.model.thresholds

    def window_count(self, text: str) -> int:
        return self.model.window_count(text)

    def extract(self, text: str) -> Extraction:
        result = self.model.extract(text)
        location = result.location_text
        if location is None:
            return result
        start = text.find(location)
        if _whole(text, start, start + len(location)):
            return result
        recovered = _recover(text, _span_tags(self.model, text)) if start >= 0 else None
        return replace(result, location_text=recovered)
