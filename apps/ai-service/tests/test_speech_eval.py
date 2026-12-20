"""S8b B8 speech evaluation tooling (stdlib only): M-WER normalization, WER/CER, latency
statistics, frozen SYRA subsets and temp-audio cleanup. [FR-013, FR-014, NFR-003]"""

from __future__ import annotations

import random
from pathlib import Path
from typing import Any

import pytest

from eval.speech.normalize import normalize_text
from eval.speech.stats import latency_summary, percentile
from eval.speech.subsets import take_bounded
from eval.speech.tempaudio import temp_audio_file
from eval.speech.wer import corpus_cer, corpus_wer, edit_distance


def test_fr013_mwer_removes_diacritics_punctuation_and_tatweel() -> None:
    assert normalize_text("حَرِيقٌ، في الــبيت!") == "حريق في البيت"


def test_fr013_mwer_normalizes_hamza_and_madda_forms_only() -> None:
    assert normalize_text("أحمد إلى آخر") == "احمد الى اخر"


def test_fr013_mwer_keeps_ta_marbuta_and_alef_maqsura_distinct() -> None:
    assert normalize_text("مدرسة على") == "مدرسة على"
    assert normalize_text("مدرسه علي") == "مدرسه علي"


def test_fr013_mwer_maps_eastern_digits_and_drops_syra_tags() -> None:
    assert normalize_text("الطابق ٣ <pause> فيه <noise> دخان") == "الطابق 3 فيه دخان"


def test_fr013_edit_distance_counts_substitutions_insertions_deletions() -> None:
    assert edit_distance(["a", "b", "c"], ["a", "x", "c", "d"]) == 2
    assert edit_distance([], ["a"]) == 1
    assert edit_distance(["a"], []) == 1


def test_fr013_corpus_wer_and_cer_sum_errors_over_reference_length() -> None:
    refs = ["في حريق", "سيارة"]
    hyps = ["في حريق كبير", "سياره"]
    # words: 1 insertion over 3 reference words; chars: "سيارة" vs "سياره" 1 sub
    assert corpus_wer(refs, hyps) == pytest.approx(2 / 3)
    assert corpus_cer(["ab"], ["ax"]) == pytest.approx(0.5)


def test_nfr003_percentile_uses_linear_interpolation() -> None:
    values = [1.0, 2.0, 3.0, 4.0, 5.0]
    assert percentile(values, 50) == pytest.approx(3.0)
    assert percentile(values, 95) == pytest.approx(4.8)
    assert percentile([7.0], 95) == pytest.approx(7.0)


def test_nfr003_latency_summary_reports_p50_p95_and_rtf() -> None:
    summary = latency_summary(latencies_s=[1.0, 2.0, 3.0], audio_s=[10.0, 10.0, 10.0])
    assert summary["n"] == 3
    assert summary["p50_s"] == pytest.approx(2.0)
    assert summary["p95_s"] == pytest.approx(2.9)
    assert summary["rtf"] == pytest.approx(0.2)


def _clips(n: int, seconds: float) -> list[dict[str, object]]:
    return [{"id": f"c{i:03d}", "duration": seconds, "source": "s", "shard": 0} for i in range(n)]


def test_fr013_subset_sampling_stays_within_the_time_budget() -> None:
    chosen = take_bounded(_clips(100, 10.0), 200.0, random.Random(1))
    assert len(chosen) == 20
    assert sum(float(str(r["duration"])) for r in chosen) <= 200.0


def test_fr013_subset_sampling_is_deterministic_for_a_seed() -> None:
    first = take_bounded(_clips(100, 7.0), 300.0, random.Random(5))
    second = take_bounded(_clips(100, 7.0), 300.0, random.Random(5))
    assert [r["id"] for r in first] == [r["id"] for r in second]
    third = take_bounded(_clips(100, 7.0), 300.0, random.Random(6))
    assert [r["id"] for r in first] != [r["id"] for r in third]


def test_fr013_bench_temp_audio_removed_on_success_and_failure(tmp_path: Path) -> None:
    with temp_audio_file(b"RIFF....", suffix=".wav", directory=tmp_path) as path:
        assert path.exists()
    assert list(tmp_path.iterdir()) == []

    with pytest.raises(RuntimeError), temp_audio_file(b"x", directory=tmp_path):
        raise RuntimeError("inference failed")
    assert list(tmp_path.iterdir()) == []


def test_nfr003_whisper_selection_prefers_lowest_wer_within_the_latency_allocation() -> None:
    from eval.speech.bench import select_config  # noqa: PLC0415 - benchmark CLI module

    rows: list[dict[str, Any]] = [
        {"key": "m|fast-worse|ar", "status": "ok", "wer": 0.40, "p95_60s": 3.0},
        {"key": "m|slow-best|ar", "status": "ok", "wer": 0.30, "p95_60s": 25.0},  # over 18 s
        {"key": "m|ok-best|auto", "status": "ok", "wer": 0.33, "p95_60s": 4.0},
        {"key": "m|ok-tie|ar", "status": "ok", "wer": 0.334, "p95_60s": 9.0},
        {"key": "m|ok-tie-faster|ar", "status": "ok", "wer": 0.333, "p95_60s": 6.0},
        {"key": "m|oom|ar", "status": "oom"},
    ]
    chosen = select_config(rows)
    assert chosen is not None
    # within 0.5 pt: forced Arabic beats auto-detect, then the lower P95 wins
    assert chosen["key"] == "m|ok-tie-faster|ar"
    assert select_config([rows[1], rows[5]]) is None
