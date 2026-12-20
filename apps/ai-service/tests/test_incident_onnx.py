"""B7 postprocessing and activation gates [FR-015, FR-016, NFR-005]."""

import hashlib
import json
from pathlib import Path

import pytest

from app.core.config import Settings
from app.services import incident_onnx
from app.services.incident_onnx import decode, load_extractor
from app.services.interfaces import InferenceError, ModelNotLoadedError


def test_fr016_nfr005_later_window_keeps_original_span_and_calibrated_confidence() -> None:
    result = decode(
        "في حريق بحلب",
        "version",
        (1.0, 2.0),
        ([[0.0] * 13, [10.0] + [0.0] * 12], [[0.0] * 4, [0.0, 0.0, 0.0, 8.0]]),
        [(0, 0, 0), (0, 2, 0), (3, 7, 0), (8, 9, 1), (9, 12, 2), (0, 0, 0)],
    )
    assert result.type_slug == "fire"
    assert result.type_confidence == pytest.approx(0.925193, abs=1e-5)
    assert result.severity == "critical"
    assert result.severity_confidence == pytest.approx(0.711235, abs=1e-5)
    assert result.location_text == "بحلب"


def test_fr016_no_type_has_no_severity_and_long_span_is_not_cut() -> None:
    result = decode(
        "a" * 256, "v", (1.0, 1.0), ([[0.0] * 12 + [5.0]], [[0.0, 0.0, 0.0, 8.0]]), [(0, 256, 1)]
    )
    assert result.type_slug is None
    assert result.severity is None
    assert result.location_text is None


def test_fr016_invalid_numeric_output_rejected() -> None:
    with pytest.raises(InferenceError):
        decode("a", "v", (1.0, 1.0), ([[float("nan")] * 13], [[0.0] * 4]), [])


@pytest.mark.parametrize("version", ["unset", "../other", "v1"])
def test_fr015_no_verified_model_no_inference(tmp_path: Path, version: str) -> None:
    engine = load_extractor(
        Settings(models_dir=tmp_path, model_version=version, extraction_enabled=True)
    )
    with pytest.raises(ModelNotLoadedError):
        engine.window_count("a")


@pytest.mark.parametrize("repo", ["UBC-NLP/MARBERTv2", "aubmindlab/bert-base-arabertv02"])
def test_nfr005_research_or_excluded_model_cannot_reach_runtime(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, repo: str
) -> None:
    folder = tmp_path / "nlp" / "istigaba-incident@v1"
    (folder / "tokenizer").mkdir(parents=True)
    files = {}
    for name in incident_onnx.REQUIRED:
        data = (
            {"type": incident_onnx.TYPES, "severity": incident_onnx.LEVELS, "span": ["O", "B", "I"]}
            if name == "labels.json"
            else {}
        )
        content = json.dumps(data).encode()
        (folder / name).write_bytes(content)
        files[name] = hashlib.sha256(content).hexdigest()
    (folder / "manifest.json").write_text(
        json.dumps(
            {
                "name": "istigaba-incident",
                "version": "v1",
                "dataset_version": "syr-synth-v1",
                "source": {"repo": repo, "revision": "1234"},
                "files": files,
                "thresholds": {"type": 0.6, "severity": 0.5},
            }
        ),
        encoding="utf8",
    )

    def forbidden(*args: object) -> None:
        pytest.fail("unapproved model reached the inference backend")

    monkeypatch.setattr(incident_onnx, "OnnxIncidentExtractor", forbidden)
    model = load_extractor(
        Settings(models_dir=tmp_path, model_version="v1", extraction_enabled=True)
    )
    with pytest.raises(ModelNotLoadedError):
        model.window_count("example")
