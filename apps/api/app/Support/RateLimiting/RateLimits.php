<?php

namespace App\Support\RateLimiting;

use App\Support\Idempotency\IdempotencyStore;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

/**
 * Named limiters for `throttle:<name>` (NFR-011, config/rate-limits.php). Keyed per user when
 * authenticated, per IP otherwise. Exceeding one throws ThrottleRequestsException, which the error
 * renderer maps to 429 `rate_limited` + Retry-After.
 */
final class RateLimits
{
    public static function register(): void
    {
        RateLimiter::for('login', fn (Request $r) => Limit::perMinute(self::limit('login.per_minute'))->by(self::ip($r)));
        RateLimiter::for('refresh', fn (Request $r) => Limit::perMinute(self::limit('refresh.per_minute'))->by(self::ip($r)));
        RateLimiter::for('location', fn (Request $r) => Limit::perMinute(self::limit('location.per_minute'))->by(self::userOrIp($r)));
        RateLimiter::for('sos', fn (Request $r) => self::sos($r));
        RateLimiter::for('registration-code', fn (Request $r) => [
            Limit::perHour(self::limit('register.per_hour'))->by('hour:'.self::ip($r)),
            Limit::perDay(self::limit('register.per_day'))->by('day:'.self::ip($r)),
        ]);
        RateLimiter::for('register', fn (Request $r) => [
            Limit::perHour(self::limit('register.per_hour'))->by('hour:'.self::ip($r)),
            Limit::perDay(self::limit('register.per_day'))->by('day:'.self::ip($r)),
        ]);
        RateLimiter::for('identity-reveal', fn (Request $r) => Limit::perHour(self::limit('identity_reveal.per_hour'))->by(self::userOrIp($r)));
        RateLimiter::for('chat-send', fn (Request $r) => Limit::perMinute(self::limit('chat_send.per_minute'))
            ->by(self::userOrIp($r).':'.strtolower((string) $r->route('reportId'))));
        RateLimiter::for('export', fn (Request $r) => Limit::perHour(self::limit('export.per_hour'))->by(self::userOrIp($r)));
        RateLimiter::for('field-action', fn (Request $r) => Limit::perHour(self::limit('field_action.per_hour'))->by(self::userOrIp($r)));
        RateLimiter::for('authenticated', fn (Request $r) => Limit::perMinute(self::limit('authenticated.per_minute'))->by(self::userOrIp($r)));
        RateLimiter::for('unauthenticated', fn (Request $r) => Limit::perMinute(self::limit('unauthenticated.per_minute'))->by(self::ip($r)));
    }

    /** @return Limit|list<Limit> */
    private static function sos(Request $request): Limit|array
    {
        $user = $request->user()?->getAuthIdentifier();
        $key = $request->header('Idempotency-Key');
        if (is_string($user) && is_string($key) && Str::isUuid($key)
            && app(IdempotencyStore::class)->find('sos', $user, $key) !== null) {
            // Server-only marker for the shared quota middleware on this same request.
            $request->attributes->set('istigaba.sos_replay', true);

            return Limit::none();
        }

        return [Limit::perMinute(self::limit('sos.per_minute'))->by('min:'.self::userOrIp($request))];
    }

    private static function limit(string $key): int
    {
        return (int) config("rate-limits.{$key}");
    }

    private static function ip(Request $request): string
    {
        return 'ip:'.$request->ip();
    }

    private static function userOrIp(Request $request): string
    {
        $id = $request->user()?->getAuthIdentifier();

        return is_scalar($id) ? 'user:'.$id : self::ip($request);
    }
}
