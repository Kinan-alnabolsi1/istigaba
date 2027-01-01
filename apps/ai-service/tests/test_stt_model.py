"""B8, FR-013/014 and NFR-014. Offline model startup and raw transcription."""

import hashlib
import json
import sys
from collections.abc import Iterator
from pathlib import Path
from threading import Event
from types import SimpleNamespace

import pytest
from fastapi import Request
from fastapi.testclient import TestClient
from starlette.types import Message

from app.core.config import Settings, get_settings
from app.main import create_app, default_routers
from app.services import whisper
from app.services.interfaces import InferenceError
from tests.conftest import TEST_KEY


@pytest.mark.parametrize(
    ("device", "enabled", "expected"), [("cuda", "1", 1), ("cuda", "0", 0), ("cpu", "1", 0)]
)
def test_nfr003_warm_only_local_cuda_before_first_report(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, device: str, enabled: str, expected: int
) -> None:
    _model(tmp_path)
    started: list[object] = []
    engine = object()
    monkeypatch.setenv("AI_LOCAL_STT_WARMUP", enabled)
    monkeypatch.setattr(whisper, "_open_model", lambda *_: engine)
    monkeypatch.setattr(whisper, "_warm_decoder", started.append)
    settings = Settings.model_validate(
        {"stt_enabled": True, "models_dir": tmp_path, "stt_device": device}
    )
    assert isinstance(whisper.load_transcriber(settings), whisper.FasterWhisperTranscriber)
    assert started == [engine] * expected


def test_nfr003_warmup_consumes_one_lazy_step_on_silence(monkeypatch: pytest.MonkeyPatch) -> None:
    silence = object()
    steps: list[int] = []

    def zeros(length: int, *, dtype: object) -> object:
        assert length == 16_000
        assert dtype is float
        return silence

    class Engine:
        def transcribe(self, audio: object, **options: object) -> tuple[object, object]:
            assert audio is silence
            assert options["max_new_tokens"] == 1
            assert options["vad_filter"] is False

            def decode() -> Iterator[int]:
                steps.append(1)
                yield 1
                pytest.fail("startup must not consume additional segments")

            return decode(), None

    monkeypatch.setitem(sys.modules, "numpy", SimpleNamespace(zeros=zeros, float32=float))
    whisper._warm_decoder(Engine())
    assert steps == [1]


def test_nfr003_optional_warmup_failure_keeps_loaded_model(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _model(tmp_path)
    monkeypatch.setenv("AI_LOCAL_STT_WARMUP", "1")
    engine = object()
    monkeypatch.setattr(whisper, "_open_model", lambda *_: engine)

    def fail(_: object) -> None:
        raise RuntimeError("unavailable")

    monkeypatch.setattr(whisper, "_warm_decoder", fail)
    settings = Settings.model_validate(
        {"stt_enabled": True, "models_dir": tmp_path, "stt_device": "cuda"}
    )
    stt = whisper.load_transcriber(settings)
    assert isinstance(stt, whisper.FasterWhisperTranscriber)
    assert stt.engine is engine


def test_nfr003_disconnected_voice_stops_before_next_window(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The caller has timed out. Do not decode further windows or return partial words."""
    disconnected = Event()
    extra = Event()

    class Engine:
        def transcribe(self, path: str, **options: object) -> tuple[object, object]:
            def segments() -> Iterator[SimpleNamespace]:
                yield SimpleNamespace(text="part")
                extra.set()
                yield SimpleNamespace(text="more")

            return segments(), SimpleNamespace(duration=59)

    original = Request.receive

    async def drop() -> Message:
        disconnected.set()
        return {"type": "http.disconnect"}

    def receive(request: Request) -> object:
        if getattr(request, "_stream_consumed", False):
            return drop
        return original.__get__(request, Request)

    settings = Settings(stt_enabled=True, internal_key=TEST_KEY, audio_tmp_dir=tmp_path)
    monkeypatch.setattr(Request, "receive", property(receive))
    monkeypatch.setattr(
        "app.main.load_transcriber", lambda _: whisper.FasterWhisperTranscriber(Engine())
    )
    app = create_app(default_routers())
    app.dependency_overrides[get_settings] = lambda: settings
    with TestClient(app) as client:
        response = client.post(
            "/transcribe",
            files={"audio": ("test", b"fixture")},
            headers={"X-Internal-Key": TEST_KEY},
        )
    assert disconnected.is_set()
    assert not extra.is_set()
    assert response.status_code == 503
    assert not list(tmp_path.iterdir())


def test_nfr003_stop_between_segments_never_returns_partial_transcript(tmp_path: Path) -> None:
    stopped = Event()
    extra = Event()

    class Engine:
        def transcribe(self, path: str, **options: object) -> tuple[object, object]:
            def segments() -> Iterator[SimpleNamespace]:
                stopped.set()
                yield SimpleNamespace(text="partial")
                extra.set()

            return segments(), SimpleNamespace(duration=59)

    with pytest.raises(InferenceError):
        whisper.FasterWhisperTranscriber(Engine()).transcribe(tmp_path / "fake", cancelled=stopped)
    assert not extra.is_set()


@pytest.mark.parametrize("mode", ["off", "on", "filter_error"])
def test_fr014_fr018_local_filter_keeps_raw_words_and_removes_audio(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, mode: str
) -> None:
    _model(tmp_path)
    settings = Settings(
        stt_enabled=True,
        models_dir=tmp_path,
        internal_key=TEST_KEY,
        audio_tmp_dir=tmp_path / "audio",
    )
    samples = object()

    def prepare(path: Path) -> object:
        assert path.read_bytes() == b"fixture"
        if mode == "filter_error":
            raise ValueError("private data")
        return samples

    class Engine:
        def transcribe(self, audio: object, **options: object) -> tuple[object, object]:
            assert options["vad_filter"] is True
            assert options["language"] == "ar"
            assert options["beam_size"] == 5
            assert options["condition_on_previous_text"] is False
            if mode == "off":
                assert isinstance(audio, str)
            else:
                assert audio is samples
            return iter([SimpleNamespace(text=" ما في مصابين بالحي ")]), SimpleNamespace(duration=2)

    if mode == "off":
        monkeypatch.delenv("AI_LOCAL_DENOISE", raising=False)
    else:
        monkeypatch.setenv("AI_LOCAL_DENOISE", "1")
    monkeypatch.setattr(whisper, "_open_model", lambda *_: Engine())
    monkeypatch.setattr(whisper, "prepare_audio", prepare)
    monkeypatch.setattr("app.main.get_settings", lambda: settings)
    app = create_app(default_routers())
    app.dependency_overrides[get_settings] = lambda: settings
    with TestClient(app) as client:
        response = client.post(
            "/transcribe",
            files={"audio": ("sample.wav", b"fixture")},
            headers={"X-Internal-Key": TEST_KEY},
        )
    assert not list((tmp_path / "audio").iterdir())
    if mode == "filter_error":
        assert response.status_code == 503
        assert response.json()["code"] == "inference_failed"
        assert "private data" not in response.text
    else:
        assert response.status_code == 200
        assert response.json()["text"] == " ما في مصابين بالحي "
        assert response.json()["stt_model_version"] == whisper.MODEL + (
            "+nr1" if mode == "on" else ""
        )


def _model(root: Path) -> Path:
    model = root / "stt" / "faster-whisper-large-v3@edaa852ec7e1"
    model.mkdir(parents=True)
    files = {}
    for name in (
        "model.bin",
        "config.json",
        "tokenizer.json",
        "vocabulary.json",
        "preprocessor_config.json",
    ):
        (model / name).write_bytes(b"fixture")
        files[name] = hashlib.sha256(b"fixture").hexdigest()
    (model / "manifest.json").write_text(
        json.dumps(
            {
                "name": "faster-whisper-large-v3",
                "source_repo": "Systran/faster-whisper-large-v3",
                "revision": "edaa852ec7e145841d8ffdb056a99866b5f0a478",
                "sha256": files,
            }
        ),
        encoding="utf-8",
    )
    return model


@pytest.mark.parametrize("mode", ["disabled", "tampered", "missing", "ok"])
def test_fr013_fr014_nfr014_startup_gate_checksum_and_raw_result(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, mode: str
) -> None:
    monkeypatch.delenv("AI_LOCAL_DENOISE", raising=False)
    model = _model(tmp_path)
    settings = Settings(
        stt_enabled=mode != "disabled",
        models_dir=tmp_path,
        internal_key=TEST_KEY,
        audio_tmp_dir=tmp_path / "audio",
    )
    if mode == "tampered":
        (model / "model.bin").write_bytes(b"bad")
    if mode == "missing":
        (model / "tokenizer.json").unlink()
    calls: list[tuple[Path, str, str]] = []

    class Engine:
        def transcribe(self, path: str, **options: object) -> tuple[object, object]:
            assert Path(path).read_bytes() == b"fixture"
            assert options == dict(
                language="ar",
                task="transcribe",
                beam_size=5,
                vad_filter=True,
                condition_on_previous_text=False,
            )
            return iter(
                [SimpleNamespace(text="  raw"), SimpleNamespace(text=" words ")]
            ), SimpleNamespace(duration=1.2)

    def load(path: Path, device: str, compute: str) -> Engine:
        calls.append((path, device, compute))
        return Engine()

    monkeypatch.setattr(whisper, "_open_model", load)
    monkeypatch.setattr("app.main.get_settings", lambda: settings)
    app = create_app(default_routers())
    app.dependency_overrides[get_settings] = lambda: settings
    with TestClient(app) as client:
        assert len(calls) == int(mode == "ok")
        for _ in range(2):
            res = client.post(
                "/transcribe",
                files={"audio": ("sample.wav", b"fixture")},
                headers={"X-Internal-Key": TEST_KEY},
            )
            if mode == "ok":
                assert res.status_code == 200
                assert res.json()["text"] == "  raw words "
                assert "large-v3" in res.json()["stt_model_version"]
            else:
                assert res.status_code == 503
                assert res.json()["code"] == (
                    "ai_disabled" if mode == "disabled" else "model_not_loaded"
                )
            assert not list((tmp_path / "audio").glob("*"))
        assert calls == ([(model, "cuda", "float16")] if mode == "ok" else [])
