"""Frozen SYRA subsets (owner route C-1, 2026-12-18): seeded, time-bounded clip samples.

SYRA has no speaker or episode metadata and one dominant source, so ``bench.cmd_subsets``
draws dev and held-out test from distant, disjoint shard blocks and keeps the second source
as a separate cross-source held-out set.
"""

from __future__ import annotations

import random
from collections.abc import Sequence
from typing import Any

Row = dict[str, Any]


def take_bounded(rows: Sequence[Row], budget: float, rng: random.Random) -> list[Row]:
    """Seeded sample of whole clips whose total duration stays within ``budget`` seconds."""
    pool = sorted(rows, key=lambda r: str(r["id"]))
    rng.shuffle(pool)
    chosen: list[Row] = []
    used = 0.0
    for row in pool:
        duration = float(row["duration"])
        if used + duration <= budget:
            chosen.append(row)
            used += duration
    return sorted(chosen, key=lambda r: str(r["id"]))
