<?php

namespace Tests\Support;

use App\Support\Time\MonotonicClock;

/** A monotonic clock that only moves when a test advances it (S8 deadline tests). */
final class FakeMonotonicClock implements MonotonicClock
{
    public function __construct(private int $nowNs = 1_000_000_000_000) {}

    public function nowNs(): int
    {
        return $this->nowNs;
    }

    public function advanceMs(float $milliseconds): void
    {
        $this->nowNs += (int) round($milliseconds * 1_000_000);
    }
}
