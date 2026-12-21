"""S8 bounded local development pairing, no licensed data in fixtures."""

from typing import Any

import pytest

from eval.speech.paired_local import compare, select


def test_fr014_excludes_original_and_concatenated_benchmark_parts() -> None:
    rows: list[dict[str, Any]] = [
        {"id": str(i), "duration": d, "shard": 2} for i, d in enumerate([5, 15, 30] * 12)
    ]
    excluded: list[dict[str, Any]] = [{"id": "7"}, {"id": "concat", "parts": ["12", "20"]}]
    sample = select(rows, excluded)
    assert sample == select(list(reversed(rows)), excluded)
    assert len(sample) == len({r["id"] for r in sample}) == 13
    assert not {"7", "12", "20"}.intersection(r["id"] for r in sample)
    assert [r["duration"] for r in sample[:12]] == [5] * 4 + [15] * 4 + [30] * 4
    assert sample[12]["duration"] == 5


@pytest.mark.parametrize("bad", ["../other", "a/b", "a\\b", "a:b", "."])
def test_nfr014_rejects_invalid_dev_ids(bad: str) -> None:
    with pytest.raises(ValueError, match="dev pool"):
        select([{"id": bad, "duration": 5, "shard": 2}], [])


def test_nfr005_agreement_separates_shared_abstentions_and_empty_speech() -> None:
    a = ("fire", None, "private")
    b = ("fire", "high", "other")
    result = compare([(a, b), (a, a), (a, None)])
    assert result["type"] == {"equal": 2, "both_null": 0, "both_shown": 2}
    assert result["severity"] == {"equal": 1, "both_null": 1, "both_shown": 0}
    assert result["location"] == {"equal": 1, "both_null": 0, "both_shown": 2}
    assert "private" not in str(result)
