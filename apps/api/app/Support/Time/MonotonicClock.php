<?php

namespace App\Support\Time;

/** Monotonic nanosecond clock for deadlines (S8 §3.6, rule A1). Never mixed with wall-clock time. */
interface MonotonicClock
{
    public function nowNs(): int;
}
