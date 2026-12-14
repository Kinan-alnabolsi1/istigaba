<?php

namespace App\Modules\AiDrafts\Quota;

use App\Modules\AiDrafts\Exceptions\AiComponentUnavailable;
use App\Modules\AiDrafts\Exceptions\AiInputTooLong;
use Closure;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Support\Facades\RateLimiter;

/**
 * AI draft quota (NFR-011, S8 §3.7, A-6): text and voice drafts share `rate-limits.ai_draft.per_hour`
 * per user. The limit is checked before dispatch, one hit is reserved atomically just before the AI
 * call, and it is released when the call ended without inference (not activated, busy, connect
 * failure, no deadline left, rejected before inference, `input_too_long` on text).
 */
final class AiDraftQuota
{
    private const DECAY_SECONDS = 3600;

    /**
     * @template T
     *
     * @param  Closure(): T  $dispatch  the AI call(s) and whatever follows them in the request
     * @return T
     */
    public function run(string $userId, Closure $dispatch): mixed
    {
        $key = $this->key($userId);
        $max = $this->max();
        if (RateLimiter::tooManyAttempts($key, $max)) {
            throw $this->tooMany($key);
        }
        // increment() is an atomic cache increment, so concurrent reservations can't both pass.
        if (RateLimiter::increment($key, self::DECAY_SECONDS) > $max) {
            $this->release($key);
            throw $this->tooMany($key);
        }

        try {
            return $dispatch();
        } catch (AiComponentUnavailable $e) {
            if (! $e->inferenceAttempted) {
                $this->release($key);
            }
            throw $e;
        } catch (AiInputTooLong $e) {
            $this->release($key);
            throw $e;
        }
    }

    public function used(string $userId): int
    {
        return RateLimiter::attempts($this->key($userId));
    }

    private function release(string $key): void
    {
        RateLimiter::decrement($key, self::DECAY_SECONDS);
    }

    private function tooMany(string $key): ThrottleRequestsException
    {
        return new ThrottleRequestsException('Too Many Attempts.', null, [
            'Retry-After' => (string) max(1, RateLimiter::availableIn($key)),
        ]);
    }

    private function key(string $userId): string
    {
        return 'ai-draft:'.$userId;
    }

    private function max(): int
    {
        return (int) config('rate-limits.ai_draft.per_hour');
    }
}
