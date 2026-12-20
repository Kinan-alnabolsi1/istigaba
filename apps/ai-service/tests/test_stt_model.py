"""B8, FR-013/014 and NFR-014. Offline model startup and raw transcription."""

import hashlib
import json
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import create_app, default_routers
from app.services import whisper
from tests.conftest import TEST_KEY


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
