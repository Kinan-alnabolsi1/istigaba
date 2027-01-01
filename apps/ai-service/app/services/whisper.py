"""B8 selected decoder. Offline only, no body, path or library diagnostics in logs."""

import logging
import os
import site
import sys
from pathlib import Path
from threading import Event
from typing import Any

from app.core.config import Settings
from app.services.audio_filter import prepare_audio
from app.services.interfaces import InferenceError, Transcriber, TranscriptResult
from app.services.registry import load_manifest
from app.services.unavailable import UnavailableTranscriber

REVISION = "edaa852ec7e145841d8ffdb056a99866b5f0a478"
MODEL = f"faster-whisper-large-v3@{REVISION[:12]}"
REQUIRED = {
    "model.bin",
    "config.json",
    "preprocessor_config.json",
    "tokenizer.json",
    "vocabulary.json",
}


def _open_model(path: Path, device: str, compute: str) -> Any:
    if sys.platform == "win32" and device != "cpu":
        for root in site.getsitepackages():
            for directory in (Path(root) / "nvidia").glob("*/bin"):
                if str(directory) not in os.environ["PATH"].split(os.pathsep):
                    os.environ["PATH"] = f"{directory}{os.pathsep}{os.environ['PATH']}"
    from faster_whisper import WhisperModel  # noqa: PLC0415 - optional inference environment

    logging.getLogger("faster_whisper").disabled = True
    return WhisperModel(str(path), device=device, compute_type=compute, local_files_only=True)


def _warm_decoder(engine: Any) -> None:
    """Local CUDA startup only. Exercise the lazy decoder on in-memory silence, never a report."""
    import numpy as np  # noqa: PLC0415 - inference environment

    # The normal readiness check runs VAD, which skips the decoder on silence.
    # Here just one decoder token is sufficient to initialize its GPU kernels.
    segments, _ = engine.transcribe(
        np.zeros(16_000, dtype=np.float32),
        language="ar",
        task="transcribe",
        beam_size=5,
        vad_filter=False,
        condition_on_previous_text=False,
        max_new_tokens=1,
        temperature=0.0,
    )
    next(iter(segments), None)


class FasterWhisperTranscriber:
    def __init__(self, engine: Any, *, denoise: bool = False) -> None:
        self.engine = engine
        self.denoise = denoise

    def transcribe(self, path: Path, *, cancelled: Event | None = None) -> TranscriptResult:
        try:
            if cancelled is not None and cancelled.is_set():
                raise InferenceError
            segments, info = self.engine.transcribe(
                prepare_audio(path) if self.denoise else str(path),
                language="ar",
                task="transcribe",
                beam_size=5,
                vad_filter=True,
                condition_on_previous_text=False,
            )
            # faster-whisper decodes lazily. Stop before requesting another window
            # if the HTTP peer left. Never publish the words already decoded.
            words: list[str] = []
            if cancelled is not None and cancelled.is_set():
                raise InferenceError
            for segment in segments:
                if cancelled is not None and cancelled.is_set():
                    raise InferenceError
                words.append(segment.text)
            return TranscriptResult(
                "".join(words),
                round(info.duration * 1000),
                MODEL + "+nr1" if self.denoise else MODEL,
            )
        except Exception:
            raise InferenceError from None


def load_transcriber(settings: Settings) -> Transcriber:
    if not settings.stt_enabled or settings.models_dir is None:
        return UnavailableTranscriber()
    path = settings.models_dir / "stt" / MODEL
    try:
        manifest = load_manifest(path)
        if (
            manifest.source_repo != "Systran/faster-whisper-large-v3"
            or manifest.source_revision != REVISION
            or not REQUIRED.issubset(manifest.files)
        ):
            return UnavailableTranscriber()
        device = settings.stt_device
        if device == "auto":
            import ctranslate2  # noqa: PLC0415 - optional inference environment

            device = "cuda" if ctranslate2.get_cuda_device_count() else "cpu"
        engine = _open_model(path, device, "float16" if device == "cuda" else "int8")
        if device == "cuda" and os.environ.get("AI_LOCAL_STT_WARMUP") == "1":
            try:
                _warm_decoder(engine)
            except Exception:
                # Optional startup work must not disable an otherwise usable decoder.
                logging.getLogger("istigaba.ai").warning("whisper.warmup_skipped")
        return FasterWhisperTranscriber(
            engine,
            denoise=os.environ.get("AI_LOCAL_DENOISE") == "1",
        )
    except Exception:
        # Missing wheels, invalid weights and GPU initialization all fail before inference.
        return UnavailableTranscriber()
