"""Temporary audio files that are always removed (H2 spirit for the benchmark)."""

from __future__ import annotations

import os
import tempfile
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path


@contextmanager
def temp_audio_file(
    data: bytes, suffix: str = ".wav", directory: Path | None = None
) -> Iterator[Path]:
    handle, name = tempfile.mkstemp(suffix=suffix, dir=directory)
    path = Path(name)
    try:
        with os.fdopen(handle, "wb") as out:
            out.write(data)
        yield path
    finally:
        path.unlink(missing_ok=True)
