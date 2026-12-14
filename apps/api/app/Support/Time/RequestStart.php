<?php

namespace App\Support\Time;

use Illuminate\Http\Request;

/**
 * Where a request's server deadline starts (S8 §3.6 T-START). ISTIGABA_START_NS is recorded by the first
 * statement of public/index.php; without it (console, tests) the first middleware's hrtime mark
 * `istigaba.started_at` is used, and failing that the current monotonic time. Only monotonic values.
 */
final class RequestStart
{
    public const ATTRIBUTE = 'istigaba.started_at';

    public static function ns(Request $request, ?MonotonicClock $clock = null): int
    {
        $boot = self::bootNs();
        if ($boot !== null) {
            return $boot;
        }
        $mark = $request->attributes->get(self::ATTRIBUTE);
        if (is_int($mark)) {
            return $mark;
        }

        return ($clock ?? app(MonotonicClock::class))->nowNs();
    }

    /** ISTIGABA_START_NS when the request entered through public/index.php, otherwise null. */
    public static function bootNs(): ?int
    {
        if (! defined('ISTIGABA_START_NS')) {
            return null;
        }
        $value = constant('ISTIGABA_START_NS');

        return is_int($value) ? $value : null;
    }

    /** PHP bootstrap time (t2 → t2m) in milliseconds, or null when there is no ISTIGABA_START_NS. */
    public static function bootstrapMs(?int $startNs, int $middlewareNs): ?float
    {
        return $startNs === null ? null : round(($middlewareNs - $startNs) / 1_000_000, 1);
    }
}
