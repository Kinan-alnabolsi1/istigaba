"""Test doubles for the S8 inference interfaces.

They live in tests/ only: no fake ever serves citizens.
"""

from dataclasses import dataclass, field
from pathlib import Path
from threading import Event

from app.services.interfaces import (
    AudioDecodeError,
    Extraction,
    Thresholds,
    TranscriptResult,
)
from app.services.windowing import make_windows

STT_VERSION = "large-v3-turbo@test/int8"
NLP_VERSION = "istigaba-incident-0.0.0+fake"


@dataclass
class FakeTranscriber:
    """Returns a fixed transcript, or raises a configured error. Records the audio paths it saw."""

    text: str = "في حريق بالمزة"
    error: BaseException | None = None
    seen_paths: list[Path] = field(default_factory=list)
    seen_bytes: list[bytes] = field(default_factory=list)

    def transcribe(self, path: Path, *, cancelled: Event | None = None) -> TranscriptResult:
        self.seen_paths.append(path)
        self.seen_bytes.append(path.read_bytes())
        if self.error is not None:
            raise self.error
        return TranscriptResult(text=self.text, duration_ms=1200, stt_model_version=STT_VERSION)


@dataclass
class FakeExtractor:
    """Whitespace tokens, small windows, keyword rules; max over windows, so the last one counts."""

    window_size: int = 4
    overlap: float = 0.25
    type_rules: dict[str, tuple[str, float]] = field(
        default_factory=lambda: {"حريق": ("fire", 0.92), "غاز": ("gas_leak", 0.81)}
    )
    severity_rules: dict[str, tuple[str, float]] = field(
        default_factory=lambda: {"محبوسين": ("critical", 0.88), "دخان": ("high", 0.7)}
    )
    location: str | None = "المزة"
    type_threshold: float = 0.6
    severity_threshold: float = 0.5
    seen_windows: list[list[str]] = field(default_factory=list)
    extract_calls: int = 0
    error: BaseException | None = None

    @property
    def thresholds(self) -> Thresholds:
        return Thresholds(type=self.type_threshold, severity=self.severity_threshold)

    def window_count(self, text: str) -> int:
        return len(make_windows(text.split(), self.window_size, self.overlap))

    def extract(self, text: str) -> Extraction:
        self.extract_calls += 1
        if self.error is not None:
            raise self.error
        windows = make_windows(text.split(), self.window_size, self.overlap)
        self.seen_windows = [list(w) for w in windows]
        best_type: tuple[str | None, float] = (None, 0.0)
        best_severity: tuple[str | None, float] = (None, 0.0)
        for window in windows:
            for token in window:
                if token in self.type_rules and self.type_rules[token][1] > best_type[1]:
                    best_type = self.type_rules[token]
                if (
                    token in self.severity_rules
                    and self.severity_rules[token][1] > best_severity[1]
                ):
                    best_severity = self.severity_rules[token]
        return Extraction(
            type_slug=best_type[0],
            type_confidence=best_type[1],
            severity=best_severity[0],
            severity_confidence=best_severity[1],
            location_text=self.location,
            nlp_model_version=NLP_VERSION,
        )


def decode_error() -> AudioDecodeError:
    return AudioDecodeError("cannot decode")
