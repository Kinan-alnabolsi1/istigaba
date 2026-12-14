<?php

namespace App\Support\Time;

use Illuminate\Http\Request;

/**
 * A server deadline on the monotonic clock (S8 §3.6). It is a cooperative check: callers ask how much
 * time remains before starting a step and clip that step's own timeout to it. It interrupts nothing.
 */
final readonly class Deadline
{
    public function __construct(private int $deadlineNs, private MonotonicClock $clock) {}

    /** Deadline of `$seconds` from the request's start (ISTIGABA_START_NS, else `istigaba.started_at`). */
    public static function forRequest(Request $request, int $seconds): self
    {
        $clock = app(MonotonicClock::class);

        return new self(RequestStart::ns($request, $clock) + $seconds * 1_000_000_000, $clock);
    }

    public function remainingNs(): int
    {
        return $this->deadlineNs - $this->clock->nowNs();
    }

    public function remainingMs(): int
    {
        return (int) floor($this->remainingNs() / 1_000_000);
    }

    public function remainingSeconds(): float
    {
        return $this->remainingNs() / 1_000_000_000;
    }
}
