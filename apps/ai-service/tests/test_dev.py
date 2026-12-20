"""S8b B6/B7 dev-only calibration and bundle checks [FR-016, NFR-005]."""

from pathlib import Path

import pytest

from app.services.incident_onnx import RUNTIME_REVISIONS
from eval.dev import calibrate, macro_f1, read_dev, verify_export_files, verify_run
from training.manifest import FROZEN


def test_nfr005_dev_refuses_unpinned_input_before_parsing(tmp_path: Path) -> None:
    path = tmp_path / "dev" / "kept.jsonl"
    path.parent.mkdir()
    path.write_bytes(b"invalid")
    with pytest.raises(ValueError, match="frozen"):
        read_dev(tmp_path)


def test_nfr005_overconfident_logits_are_softened_and_null_is_suppressed() -> None:
    fit = calibrate([[8, 0], [8, 0], [8, 0], [0, 8]], [0, 0, 1, 1], 0.60, null_id=1)
    assert fit["temperature"] > 1
    assert fit["nll_after"] < fit["nll_before"]
    assert fit["selected"]["accepted"] == 3
    assert fit["selected"]["errors"] == 1


def test_nfr005_severity_ignores_unlabelled_and_respects_type_rejection() -> None:
    fit = calibrate([[2, 0], [0, 2], [0, 2]], [0, 1, -100], 0.50, blocked={1})
    assert fit["labelled"] == 2
    assert fit["selected"]["accepted"] == 1
    assert fit["selected"]["errors"] == 0


def test_nfr005_f1_counts_misses_and_false_alarms_against_no_type() -> None:
    assert macro_f1([0, 0, 1, 2], [0, 2, 1, 0], 2) == pytest.approx(0.75)


def test_nfr005_bundle_refuses_research_or_unknown_repo() -> None:
    with pytest.raises(ValueError, match="eligible"):
        verify_run({"config": {"model_name_or_path": "UBC-NLP/MARBERTv2"}}, {})


def test_nfr005_export_checksum_before_loading(tmp_path: Path) -> None:
    (tmp_path / "model.onnx").write_bytes(b"wrong model")
    with pytest.raises(ValueError, match="checksum"):
        verify_export_files(tmp_path, {"model.onnx": "0" * 64})


def test_nfr005_export_refuses_escaping_paths(tmp_path: Path) -> None:
    with pytest.raises(ValueError, match="outside"):
        verify_export_files(tmp_path, {"../unexpected": "0" * 64})


@pytest.mark.parametrize(
    "reason",
    ["valid", "incomplete", "bad_hash", "parity", "truncated", "severity", "span", "wrong_step"],
)
def test_nfr005_verify_complete_run_and_three_heads(reason: str) -> None:
    repo, revision = next(iter(RUNTIME_REVISIONS.items()))
    run = {
        "config": {"model_name_or_path": repo, "model_revision": revision, "run_id": "trial"},
        "run_id": "trial",
        "finished_step": 375 if reason == "incomplete" else 376,
        "total_steps": 376,
        "train_rows": 3000,
        "dev_rows": 500,
        "train_truncated": 0,
        "dev_truncated": int(reason == "truncated"),
        "data": {
            key: {"sha256": "x" if reason == "bad_hash" else value} for key, value in FROZEN.items()
        },
        "best_type_macro_f1": 0.81,
        "history": [{"step": 376, "type_macro_f1": 0.81}],
    }
    export = {
        "source_model": repo,
        "best_step": 94 if reason == "wrong_step" else 376,
        "run_id": "trial",
        "dev_metrics": {"type_macro_f1": 0.81},
        "parity": {
            "passed": reason != "parity",
            "rows": 500,
            "type_argmax_agreement": 1,
            "severity_argmax_agreement": 0.98 if reason == "severity" else 1,
            "span_token_agreement": 0.99 if reason == "span" else 1,
            "max_abs_diff": {"type": 0, "severity": 0, "span": 0},
        },
    }
    if reason == "valid":
        verify_run(run, export)
        return
    with pytest.raises(ValueError, match=r"provenance|parity"):
        verify_run(run, export)
