"""S8 A3: sliding windows (L-2) and the model registry (manifest + SHA-256, plan S8.md §3.1)."""

import hashlib
import json
from pathlib import Path

import pytest

from app.services.registry import RegistryError, load_manifest
from app.services.windowing import make_windows


def test_fr015_l2_windows_overlap_by_a_quarter_and_cover_every_token() -> None:
    tokens = list(range(10))

    windows = make_windows(tokens, size=4, overlap=0.25)

    assert [list(w) for w in windows] == [[0, 1, 2, 3], [3, 4, 5, 6], [6, 7, 8, 9]]
    assert {t for w in windows for t in w} == set(tokens)


def test_fr015_l2_the_last_window_always_reaches_the_end() -> None:
    windows = make_windows(list(range(11)), size=4, overlap=0.25)

    assert list(windows[-1]) == [7, 8, 9, 10]


def test_fr015_l2_short_and_empty_inputs_make_at_most_one_window() -> None:
    assert [list(w) for w in make_windows([1, 2], size=4, overlap=0.25)] == [[1, 2]]
    assert make_windows([], size=4, overlap=0.25) == []


@pytest.mark.parametrize(("size", "overlap"), [(0, 0.25), (4, 1.0), (4, -0.1)])
def test_fr015_l2_rejects_invalid_window_settings(size: int, overlap: float) -> None:
    with pytest.raises(ValueError, match="window"):
        make_windows([1, 2, 3], size=size, overlap=overlap)


def _model_dir(tmp_path: Path, *, tamper: bool = False, escape: bool = False) -> Path:
    model = tmp_path / "nlp" / "istigaba-incident@0.1.0"
    model.mkdir(parents=True)
    weights = model / "model.onnx"
    weights.write_bytes(b"weights")
    digest = hashlib.sha256(b"weights").hexdigest()
    manifest = {
        "name": "istigaba-incident",
        "version": "istigaba-incident-0.1.0+syr-incident-v1.0",
        "source": {"repo": "CAMeL-Lab/bert-base-arabic-camelbert-mix", "revision": "abc123"},
        "dataset_version": "syr-incident-v1.0",
        "files": {"../outside.bin" if escape else "model.onnx": digest},
        "thresholds": {"type": 0.61, "severity": 0.52},
        "gold_run_ids": [],
    }
    (model / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    if tamper:
        weights.write_bytes(b"tampered")
    return model


def test_registry_loads_thresholds_from_manifest(tmp_path: Path) -> None:
    manifest = load_manifest(_model_dir(tmp_path))

    assert manifest.version == "istigaba-incident-0.1.0+syr-incident-v1.0"
    assert manifest.thresholds is not None
    assert (manifest.thresholds.type, manifest.thresholds.severity) == (0.61, 0.52)


def test_registry_rejects_bad_checksum(tmp_path: Path) -> None:
    with pytest.raises(RegistryError, match="checksum"):
        load_manifest(_model_dir(tmp_path, tamper=True))


def test_registry_rejects_paths_outside_the_model_directory(tmp_path: Path) -> None:
    with pytest.raises(RegistryError, match="outside"):
        load_manifest(_model_dir(tmp_path, escape=True))


def test_registry_rejects_a_missing_manifest(tmp_path: Path) -> None:
    with pytest.raises(RegistryError, match="manifest"):
        load_manifest(tmp_path)
