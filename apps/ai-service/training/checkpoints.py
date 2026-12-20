"""Checkpoint naming and resume selection (interruption-safe training on Colab).

A checkpoint is ``step-XXXXXXXX/``; it counts only once ``COMPLETE.json`` is written last.
Writers save into ``step-XXXXXXXX.tmp/`` and rename it when complete.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from pathlib import Path

COMPLETE_MARKER = "COMPLETE.json"
_NAME = re.compile(r"^step-(\d{8})$")


def check_resume(saved: Mapping[str, object], current: Mapping[str, object]) -> None:
    for key in ("config", "data"):
        if key not in saved or saved[key] != current[key]:
            raise ValueError(f"Checkpoint {key} mismatch. Use a new run ID.")


def checkpoint_name(step: int) -> str:
    return f"step-{step:08d}"


def newest_complete_checkpoint(directory: Path) -> Path | None:
    if not directory.is_dir():
        return None
    best: tuple[int, Path] | None = None
    for child in directory.iterdir():
        match = _NAME.match(child.name)
        if match and child.is_dir() and (child / COMPLETE_MARKER).is_file():
            step = int(match.group(1))
            if best is None or step > best[0]:
                best = (step, child)
    return best[1] if best else None
