<?php

namespace App\Modules\AiDrafts\Quota;

use App\Modules\AiDrafts\Exceptions\AiComponentUnavailable;
use App\Modules\AiDrafts\Exceptions\AiInputTooLong;
use App\Support\RateLimiting\ReportQuota;
use Closure;
use Illuminate\Support\Facades\RateLimiter;

/** Charge a draft once. Refund both windows when inference definitively did not run. */
final class AiDraftQuota
{
    public function __construct(private readonly ReportQuota $reports) {}

    /**
     * @template T
     *
     * @param  Closure(): T  $dispatch  the AI call(s) and whatever follows them in the request
     * @return T
     */
    public function run(string $userId, Closure $dispatch): mixed
    {
        $refund = $this->reports->reserve($userId);

        try {
            return $dispatch();
        } catch (AiComponentUnavailable $e) {
            if (! $e->inferenceAttempted) {
                $refund();
            }
            throw $e;
        } catch (AiInputTooLong $e) {
            $refund();
            throw $e;
        }
    }

    public function used(string $userId): int
    {
        return RateLimiter::attempts(ReportQuota::key('hour', $userId));
    }
}
