"""S8 A8/B9 fixture-only checks [FR-016, NFR-005, NFR-014]."""

import json
from pathlib import Path
from typing import Any

import pytest

from eval import gp7
from eval.gp7 import check_budget, check_duplicates, check_identity, checked_bytes, reserve, score
from eval.scoring import Sample, aggregate, kappa, tokens, type_pass, wilson
from training.labels import TYPE_LABELS


def test_nfr005_wilson_and_i1_exact_boundaries() -> None:
    assert wilson(0, 600)[0] == pytest.approx(0)
    assert wilson(527, 600)[0] < 0.85 <= wilson(528, 600)[0]
    assert type_pass(510, [27] * 12)
    assert not type_pass(509, [45] * 12)
    assert not type_pass(599, [45] * 11 + [26])
    assert not type_pass(510, [45] * 11)


def test_nfr005_ordinal_and_abstention() -> None:
    assert kappa([(0, 0), (3, 3)]) == 1
    assert kappa([(0, 3), (3, 0)]) == -1
    assert kappa([(1, 1)]) is None
    rows = [
        Sample("region", "fire", "fire", "critical", "high", "ab ab", "ab"),
        Sample("region", "theft", None, "critical", None, "cd", None),
        Sample("region", "no_type", None, "insufficient", None, None, None),
        Sample("region", "theft", "fire", "low", "critical", None, "ef"),
    ]
    result = aggregate(rows, {"ab"})
    assert result["type"]["correct"] == 2
    assert result["type"]["confusion"][5][12] == 1
    assert result["severity"]["critical"] == {
        "total": 2,
        "detected": 0,
        "under": 1,
        "null": 1,
        "under_rate": 0.5,
        "miss_rate": 1,
        "false_alerts": 1,
        "precision": 0,
        "recall": 0,
    }
    assert result["severity"]["mae"] == 2
    assert result["severity"]["null_by_level"] == [0, 0, 0, 1]
    assert result["abstention"]["severity"]["abstention_precision"] == 0.5
    assert result["abstention"]["type"]["false_abstention_rate"] == pytest.approx(1 / 3)
    assert result["location"]["token_f1"] == pytest.approx(2 / 5)
    assert result["location"]["gazetteer_rate"] == 0.5
    assert "ab ab" not in json.dumps(result)
    assert result["pass"]["type_i1"] is False


def test_nfr005_folded_overlap_inclusive() -> None:
    assert tokens("أبـجد ١٢، مدرسة", fold=True) == ["ابجد", "12", "مدرسه"]
    check_duplicates(["a b c"], ["a b c d e"])
    for within, prior in [(["a b c d"], ["a b c d e"]), (["a b c d", "a b c d e"], [])]:
        with pytest.raises(ValueError, match="overlap"):
            check_duplicates(within, prior)


def test_nfr014_checksum_and_replay(tmp_path: Path) -> None:
    marker = tmp_path / "run.json"
    reserve(marker)
    with pytest.raises(FileExistsError):
        reserve(marker)
    with pytest.raises(ValueError, match="integrity"):
        checked_bytes(marker, "0" * 64)
    for n in (1, 2, 3, 4):
        with pytest.raises(ValueError, match="budget"):
            check_budget(n, 1)
    check_budget(0, 1)


def test_nfr005_isolation_and_reserved_roles() -> None:
    partition = {"places": {"g": {"test": ["a"], "dev": ["b"]}}, "test_only_roles": ["r"]}
    row = {
        "governorate": "g",
        "place": "b",
        "persona": {"role": "other"},
        "variant": "V13",
        "split": "dev",
        "card_id": "i",
    }
    check_identity([row], "dev", partition, set())
    for change in ({"persona": {"role": "r"}}, {"place": "a"}, {"variant": "V08"}):
        with pytest.raises(ValueError, match="isolation"):
            check_identity([{**row, **change}], "dev", partition, set())
    with pytest.raises(ValueError, match="isolation"):
        check_identity([row], "dev", partition, {"i"})


def test_nfr014_inference_failure_does_not_echo_text() -> None:
    class Broken:
        def window_count(self, text: str) -> int:
            raise RuntimeError(text)

    broken: Any = Broken()
    with pytest.raises(ValueError, match=r"^inference failed$") as exc:
        score([{"text": "sensitive"}], broken, set())
    assert exc.value.__suppress_context__


def test_nfr005_rejects_lightweight_tag_or_altered_freeze(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    lock = tmp_path / "freeze.json"
    lock.write_text("{}")
    monkeypatch.setattr(gp7, "LOCK", lock)
    monkeypatch.setattr(gp7, "git", lambda *args: "commit")
    with pytest.raises(ValueError, match="missing tag"):
        gp7.verify_freeze()
    monkeypatch.setattr(gp7, "git", lambda *args: "tag")
    with pytest.raises(ValueError, match="freeze digest"):
        gp7.verify_freeze()


def test_nfr005_selection_must_have_no_unapproved_shortfall() -> None:
    summary = {"items": 600, "by_type": {"fire": 45}, "shortfalls": {"gap": 1}}
    with pytest.raises(ValueError, match="selection"):
        gp7.check_selection(summary, "test", 600, {"fire": 45})
    gp7.check_selection({**summary, "shortfalls": {}}, "test", 600, {"fire": 45})


def test_nfr005_perfect_fixture_passes_and_insufficient_is_excluded() -> None:
    rows = [
        Sample(
            "region",
            y,
            y,
            "critical" if i % 2 == 0 else "low",
            "critical" if i % 2 == 0 else "low",
            "here",
            "here",
        )
        for y in TYPE_LABELS[:-1]
        for i in range(45)
    ]
    rows.extend([Sample("region", "no_type", None, "insufficient", None, None, None)] * 60)
    result = aggregate(rows, {"here"})
    assert all(result["pass"].values())
    assert result["type"]["balanced_accuracy"] == 1
    assert result["severity"]["qwk"] == 1
    assert result["location"]["token_f1"] == 1
    assert result["severity"]["n"] == 540
