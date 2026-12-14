<?php

namespace App\Support\Time;

/** The real clock: PHP's hrtime(), the same source as ISTIGABA_START_NS in public/index.php. */
final class SystemMonotonicClock implements MonotonicClock
{
    public function nowNs(): int
    {
        return hrtime(true);
    }
}
