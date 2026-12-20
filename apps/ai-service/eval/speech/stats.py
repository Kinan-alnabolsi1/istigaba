"""Latency statistics for the B8 benchmark (diagnostic; NFR-003 acceptance is end-to-end, B10)."""

from __future__ import annotations

from collections.abc import Sequence


def percentile(values: Sequence[float], p: float) -> float:
    if not values:
        raise ValueError("no values")
    ordered = sorted(values)
    position = (len(ordered) - 1) * p / 100.0
    low = int(position)
    high = min(low + 1, len(ordered) - 1)
    return ordered[low] + (ordered[high] - ordered[low]) * (position - low)


def latency_summary(latencies_s: Sequence[float], audio_s: Sequence[float]) -> dict[str, float]:
    total_audio = sum(audio_s)
    return {
        "n": float(len(latencies_s)),
        "p50_s": percentile(latencies_s, 50),
        "p95_s": percentile(latencies_s, 95),
        "max_s": max(latencies_s),
        "rtf": sum(latencies_s) / total_audio if total_audio else 0.0,
    }
