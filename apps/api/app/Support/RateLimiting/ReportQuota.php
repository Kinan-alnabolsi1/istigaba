<?php

namespace App\Support\RateLimiting;

use Closure;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Support\Facades\RateLimiter;

/** NFR-011. One pair of first-use windows per citizen across all report channels. */
final class ReportQuota
{
    /** Keep raw citizen identifiers out of cache keys, including anonymous reports. */
    public static function key(string $window, string $userId): string
    {
        return "report:{$window}:".hash_hmac('sha256', $userId, (string) config('app.key'));
    }

    /** Reserve before work. The caller can undo a reservation if inference did not run. */
    public function reserve(string $userId): Closure
    {
        $windows = [
            'hour' => 3600,
            'day' => 86400,
        ];
        $retry = 0;
        foreach ($windows as $window => $seconds) {
            $key = self::key($window, $userId);
            if (RateLimiter::tooManyAttempts($key, (int) config("rate-limits.report.per_{$window}"))) {
                $retry = max($retry, 1, RateLimiter::availableIn($key));
            }
        }
        if ($retry > 0) {
            throw $this->blocked($retry);
        }

        $hits = [];
        foreach ($windows as $window => $seconds) {
            $key = self::key($window, $userId);
            $count = RateLimiter::increment($key, $seconds);
            $hits[$key] = [$seconds, now()->timestamp + RateLimiter::availableIn($key)];
            // Another request may have taken the last slot after our check.
            if ($count > (int) config("rate-limits.report.per_{$window}")) {
                $this->release($hits);
                throw $this->blocked(max(1, RateLimiter::availableIn($key)));
            }
        }

        return fn () => $this->release($hits);
    }

    /** @param array<string, array{int, int}> $hits */
    private function release(array $hits): void
    {
        foreach ($hits as $key => [$seconds, $expiry]) {
            // A slow failed AI call must never refund a newer window.
            if (now()->timestamp < $expiry && RateLimiter::attempts($key) > 0) {
                RateLimiter::decrement($key, $seconds);
            }
        }
    }

    private function blocked(int $retry): ThrottleRequestsException
    {
        return new ThrottleRequestsException('Too Many Attempts.', null, ['Retry-After' => (string) $retry]);
    }
}
