<?php

namespace App\Support\RateLimiting;

use App\Support\Idempotency\IdempotencyStore;
use Closure;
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
        RateLimiter::for('register', fn (Request $r) => Limit::perHour(self::limit('register.per_hour'))->by(self::ip($r)));
        RateLimiter::for('refresh', fn (Request $r) => Limit::perMinute(self::limit('refresh.per_minute'))->by(self::ip($r)));
        RateLimiter::for('location', fn (Request $r) => Limit::perMinute(self::limit('location.per_minute'))->by(self::userOrIp($r)));
        RateLimiter::for('sos', fn (Request $r) => self::sos($r));
        RateLimiter::for('manual-report', fn (Request $r) => self::isExemptFromManualReport($r) ? Limit::none() : [
            Limit::perHour(self::limit('manual_report.per_hour'))->by('hour:'.self::userOrIp($r)),
            Limit::perDay(self::limit('manual_report.per_day'))->by('day:'.self::userOrIp($r)),
        ]);
        RateLimiter::for('identity-reveal', fn (Request $r) => Limit::perHour(self::limit('identity_reveal.per_hour'))->by(self::userOrIp($r)));
        RateLimiter::for('chat-send', fn (Request $r) => Limit::perMinute(self::limit('chat_send.per_minute'))
            ->by(self::userOrIp($r).':'.strtolower((string) $r->route('reportId'))));
        RateLimiter::for('export', fn (Request $r) => Limit::perHour(self::limit('export.per_hour'))->by(self::userOrIp($r)));
        RateLimiter::for('field-action', fn (Request $r) => Limit::perHour(self::limit('field_action.per_hour'))->by(self::userOrIp($r)));
        RateLimiter::for('authenticated', fn (Request $r) => Limit::perMinute(self::limit('authenticated.per_minute'))->by(self::userOrIp($r)));
        RateLimiter::for('unauthenticated', fn (Request $r) => Limit::perMinute(self::limit('unauthenticated.per_minute'))->by(self::ip($r)));
    }

    /**
     * SOS create (FR-006): 3 per minute and 10 per hour per user. A replay of a key that already created
     * a report is not counted (D-10, S5 Q2).
     *
     * @return Limit|list<Limit>
     */
    private static function sos(Request $request): Limit|array
    {
        $user = $request->user()?->getAuthIdentifier();
        $key = $request->header('Idempotency-Key');
        if (is_string($user) && is_string($key) && Str::isUuid($key)
            && app(IdempotencyStore::class)->find('sos', $user, $key) !== null) {
            return Limit::none();
        }

        return [
            Limit::perMinute(self::limit('sos.per_minute'))->by('min:'.self::userOrIp($request)),
            Limit::perHour(self::limit('sos.per_hour'))->by('hour:'.self::userOrIp($request)),
        ];
    }

    /** @var list<Closure(Request): bool> requests that don't consume the manual-report quota */
    private static array $manualReportExemptions = [];

    /**
     * A module registers a case that must not count against `manual-report` (S8 Q7: the replay of an already
     * confirmed AI draft). Keeps this class free of module dependencies.
     *
     * @param  Closure(Request): bool  $exempt
     */
    public static function exemptManualReport(Closure $exempt): void
    {
        self::$manualReportExemptions[] = $exempt;
    }

    private static function isExemptFromManualReport(Request $request): bool
    {
        foreach (self::$manualReportExemptions as $exempt) {
            if ($exempt($request)) {
                return true;
            }
        }

        return false;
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
