"""Bounded inference concurrency (L-4).

`limit` in flight plus `queue` waiting; anything more is refused immediately with 503 `busy`,
before any inference.
"""

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager


class BusyError(Exception):
    """No free slot and no queue space: 503 `busy` (no inference ran)."""


class InferenceSlots:
    def __init__(self, limit: int, queue: int) -> None:
        if limit < 0 or queue < 0:
            raise ValueError("limit and queue must be >= 0")
        self._capacity = limit + queue
        self._admitted = 0
        self._semaphore = asyncio.Semaphore(limit) if limit > 0 else None

    @asynccontextmanager
    async def admit(self) -> AsyncIterator[None]:
        if self._semaphore is None or self._admitted >= self._capacity:
            raise BusyError
        self._admitted += 1
        try:
            async with self._semaphore:
                yield
        finally:
            self._admitted -= 1
