"""S8a implementations: no model is loaded.

Every call is 503 `model_not_loaded`, and no inference runs.
"""

from pathlib import Path
from threading import Event

from app.services.interfaces import (
    Extraction,
    ModelNotLoadedError,
    Thresholds,
    TranscriptResult,
)


class UnavailableTranscriber:
    def transcribe(self, path: Path, *, cancelled: Event | None = None) -> TranscriptResult:
        raise ModelNotLoadedError


class UnavailableExtractor:
    @property
    def thresholds(self) -> Thresholds:
        raise ModelNotLoadedError

    def window_count(self, text: str) -> int:
        raise ModelNotLoadedError

    def extract(self, text: str) -> Extraction:
        raise ModelNotLoadedError
