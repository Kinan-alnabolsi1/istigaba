"""Inference interfaces (S8 plan §3.1).

S8a ships only "unavailable" implementations; real models arrive in S8b behind their own approvals.
Tests use fakes from tests/fakes.py, never weights.
"""

from dataclasses import dataclass
from pathlib import Path
from threading import Event
from typing import Protocol


@dataclass(frozen=True)
class TranscriptResult:
    """Raw transcript (T2, memory only) and the STT model version.

    The audio duration never leaves the service.
    """

    text: str
    duration_ms: int
    stt_model_version: str


@dataclass(frozen=True)
class Thresholds:
    """Dev-tuned confidence thresholds from the model manifest (C6). Below → label null (H5)."""

    type: float
    severity: float
    critical: float | None = None


@dataclass(frozen=True)
class Extraction:
    type_slug: str | None
    type_confidence: float
    severity: str | None
    severity_confidence: float
    location_text: str | None
    nlp_model_version: str
    critical_runner_up_confidence: float | None = None

    def severity_suggestion(self, thresholds: Thresholds) -> tuple[str | None, float]:
        """Apply the optional critical threshold only to high/critical ambiguity."""
        if (
            thresholds.critical is not None
            and self.type_slug is not None
            and self.type_confidence >= thresholds.type
            and self.severity == "high"
            and self.severity_confidence >= thresholds.severity
            and self.critical_runner_up_confidence is not None
            and self.critical_runner_up_confidence >= thresholds.critical
        ):
            return "critical", self.critical_runner_up_confidence
        label = self.severity if self.severity_confidence >= thresholds.severity else None
        return label, self.severity_confidence


class ModelNotLoadedError(Exception):
    """No model is available: answered as 503 `model_not_loaded`, no inference ran."""


class InferenceError(Exception):
    """Inference started and failed: 503 `inference_failed`."""


class AudioDecodeError(InferenceError):
    """The audio could not be decoded during transcription (inference was attempted)."""


class Transcriber(Protocol):
    def transcribe(self, path: Path, *, cancelled: Event | None = None) -> TranscriptResult: ...


class IncidentExtractor(Protocol):
    @property
    def thresholds(self) -> Thresholds: ...

    def window_count(self, text: str) -> int:
        """Number of model windows the text needs (L-2, L-3). Checked before any inference."""
        ...

    def extract(self, text: str) -> Extraction: ...
