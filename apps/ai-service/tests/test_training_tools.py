"""S8b Colab training tooling (stdlib only): Drive upload guard, checkpoint resume selection,
run manifest and the synthetic smoke fixture. [FR-016, NFR-005]"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import pytest

from training.checkpoints import COMPLETE_MARKER, check_resume, newest_complete_checkpoint
from training.fixture import LABELS_SEVERITY, LABELS_TYPE, make_fixture
from training.labels import (
    IGNORE,
    TYPE_LABELS,
    bio_tags,
    char_span,
    decode_span,
    severity_id,
    type_id,
)
from training.manifest import build_run_manifest, check_smoke, validate_training_inputs
from training.upload_guard import UploadRefusedError, plan_upload


def _write(path: Path, text: str) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(text.encode("utf-8"))  # exact bytes (no CRLF translation on Windows)
    return path


@pytest.fixture
def data_root(tmp_path: Path) -> Path:
    root = tmp_path / "syr-synth-v1"
    _write(root / "train" / "kept.jsonl", '{"text": "train"}\n')
    _write(root / "dev" / "kept.jsonl", '{"text": "dev"}\n')
    _write(root / "test-restricted" / "kept.jsonl", '{"text": "test"}\n')
    _write(root / "supplementary-restricted" / "items.jsonl", '{"text": "supp"}\n')
    _write(root / "configs" / "train.json", "{}")
    return root


def test_nfr005_upload_guard_allows_only_allowlisted_train_dev_configs(data_root: Path) -> None:
    plan = plan_upload(
        data_root,
        ["train/kept.jsonl", "dev/kept.jsonl", "configs/train.json"],
    )
    assert [item["path"] for item in plan["files"]] == [
        "train/kept.jsonl",
        "dev/kept.jsonl",
        "configs/train.json",
    ]
    expected = hashlib.sha256((data_root / "train" / "kept.jsonl").read_bytes()).hexdigest()
    assert plan["files"][0]["sha256"] == expected
    with pytest.raises(UploadRefusedError):
        plan_upload(data_root, ["partition.json"])


@pytest.mark.parametrize(
    "path",
    ["test-restricted/kept.jsonl", "supplementary-restricted/items.jsonl", "../outside.jsonl"],
)
def test_nfr005_upload_guard_refuses_test_and_supplementary_paths(
    data_root: Path, path: str
) -> None:
    with pytest.raises(UploadRefusedError):
        plan_upload(data_root, [path])


def test_nfr005_upload_guard_refuses_copies_of_restricted_content(data_root: Path) -> None:
    _write(data_root / "train" / "kept.jsonl", '{"text": "test"}\n')  # same bytes as test
    with pytest.raises(UploadRefusedError):
        plan_upload(data_root, ["train/kept.jsonl"])


@pytest.mark.parametrize("name", [".env", ".env.local", "hf_token.txt", "service.key", "id_rsa"])
def test_nfr005_upload_guard_refuses_env_and_secret_files(data_root: Path, name: str) -> None:
    _write(data_root / "configs" / name, "SECRET=1")
    with pytest.raises(UploadRefusedError):
        plan_upload(data_root, [f"configs/{name}"])


def test_nfr005_resume_picks_newest_complete_checkpoint(tmp_path: Path) -> None:
    for step, complete in [(100, True), (200, True), (300, False)]:
        ckpt = tmp_path / f"step-{step:08d}"
        ckpt.mkdir()
        if complete:
            (ckpt / COMPLETE_MARKER).write_text("{}", encoding="utf-8")
    (tmp_path / "step-00000400.tmp").mkdir()
    chosen = newest_complete_checkpoint(tmp_path)
    assert chosen is not None
    assert chosen.name == "step-00000200"
    assert newest_complete_checkpoint(tmp_path / "missing") is None


def test_nfr005_run_manifest_records_seed_versions_and_data_hashes(tmp_path: Path) -> None:
    data = _write(tmp_path / "train.jsonl", "x\n")
    manifest = build_run_manifest(
        run_id="r1",
        seed=42,
        config={"lr": 2e-5},
        data_files={"train": data},
        packages={"torch": "2.16.0"},
        device="cpu",
    )
    assert manifest["seed"] == 42
    assert manifest["packages"] == {"torch": "2.16.0"}
    assert manifest["data"]["train"]["sha256"] == hashlib.sha256(b"x\n").hexdigest()
    assert manifest["config"] == {"lr": 2e-5}
    json.dumps(manifest)  # serializable


def test_nfr005_fixture_is_synthetic_labelled_and_deterministic() -> None:
    rows = make_fixture(n=40, seed=3)
    assert len(rows) == 40
    assert rows == make_fixture(n=40, seed=3)
    for row in rows:
        # Same label vocabulary as the generated kept.jsonl files.
        assert row["type"] in [*LABELS_TYPE, "no_type"]
        assert row["severity"] in [*LABELS_SEVERITY, "insufficient"]
        span = row["location_span"]
        if span is not None:
            assert span in row["text"]
    assert "sos" not in LABELS_TYPE
    assert len(LABELS_TYPE) == 12


def test_fr016_type_and_severity_ids_follow_c1_and_ignore_insufficient() -> None:
    assert len(TYPE_LABELS) == 13
    assert TYPE_LABELS[-1] == "no_type"
    assert type_id("fire") == 0
    assert severity_id("critical", "fire") == 3
    assert severity_id("insufficient", "fire") == IGNORE
    assert severity_id("low", "no_type") == IGNORE


def test_fr016_location_span_bio_round_trip_returns_a_substring() -> None:
    text = "في حريق بباب توما هلأ"
    # word-level offsets standing in for tokenizer offsets; (0, 0) = special token
    offsets = [(0, 0), (0, 2), (3, 7), (8, 11), (12, 17), (18, 21), (0, 0)]
    span = char_span(text, "بباب توما")
    assert span == (8, 17)
    tags = bio_tags(offsets, span)
    assert tags == [IGNORE, 0, 0, 1, 2, 0, IGNORE]
    assert decode_span(text, offsets, tags) == "بباب توما"
    assert decode_span(text, offsets, [0] * len(offsets)) is None
    assert char_span(text, "حلب") is None


def test_nfr005_colab_notebook_matches_the_training_sources() -> None:
    from training import build_notebook  # noqa: PLC0415 - builder module, not a test helper

    committed = (build_notebook.HERE / "notebooks" / "colab_train.ipynb").read_text("utf-8")
    assert json.loads(committed) == build_notebook.build()
    assert "test-restricted" not in committed
    assert "HF_TOKEN" not in committed


def test_nfr005_real_training_requires_colab_gpu_and_matching_data(tmp_path: Path) -> None:

    tr = _write(tmp_path / "train" / "kept.jsonl", "train")
    dev = _write(tmp_path / "dev" / "kept.jsonl", "dev")
    hashes = {
        "train": hashlib.sha256(b"train").hexdigest(),
        "dev": hashlib.sha256(b"dev").hexdigest(),
    }
    for colab, cuda in [(False, True), (True, False)]:
        with pytest.raises(ValueError, match="hosted Colab"):
            validate_training_inputs(tr, dev, colab=colab, cuda=cuda, expected=hashes)
    validate_training_inputs(tr, dev, colab=True, cuda=True, expected=hashes)
    with pytest.raises(ValueError, match="Wrong frozen"):
        validate_training_inputs(dev, tr, colab=True, cuda=True, expected=hashes)
    _write(tr, "modified")
    with pytest.raises(ValueError, match="Wrong frozen"):
        validate_training_inputs(tr, dev, colab=True, cuda=True, expected=hashes)


def test_nfr005_smoke_evidence_requires_resume_and_parity() -> None:

    done = {"finished_step": 30, "resumed_from": 10}
    partial = {"stopped_early_at": 12}
    check_smoke(partial, done, {"passed": True, "rows": 65})
    for key, value in [("finished_step", 12), ("resumed_from", 0)]:
        with pytest.raises(ValueError, match="Incomplete smoke"):
            check_smoke(partial, {**done, key: value}, {"passed": True, "rows": 65})
    with pytest.raises(ValueError, match="Incomplete smoke"):
        check_smoke(partial, done, {"passed": False, "rows": 65})


def test_nfr005_resume_rejects_different_run_and_data() -> None:

    state = {"config": {"seed": 42}, "data": {"dev": {"sha256": "abc"}}}
    check_resume(state, {**state, "device": "different GPU"})
    for key in ("config", "data"):
        with pytest.raises(ValueError, match="Checkpoint"):
            check_resume(state, {**state, key: {}})
