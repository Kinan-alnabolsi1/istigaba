<?php

namespace App\Modules\AiDrafts\Actions;

use App\Modules\AiDrafts\Queries\AiDraftPurgeQuery;
use App\Support\Time\MonotonicClock;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * R-PURGE (S8 §3.10, approved): hard-delete expired unconfirmed drafts in batches, oldest first, idempotent.
 * The run budget (10 min) is checked between batches, and each batch has its own statement timeout, so a run
 * lasts at most the budget plus one bounded batch. A completed run (also one stopped by the budget) writes the
 * heartbeat with the database clock; a failed run logs `ai_drafts.purge.failed` and writes none. Counts only
 * are logged (no ids or text); the purge is not audited (H4 doesn't list it, A-2).
 */
final readonly class PurgeExpiredAiDraftsAction
{
    public const HEARTBEAT_KEY = 'ai_drafts.purge.heartbeat';

    public function __construct(
        private AiDraftPurgeQuery $drafts,
        private MonotonicClock $clock,
    ) {}

    public function handle(): int
    {
        $batch = max(1, (int) config('ai.purge.batch_size'));
        $budgetNs = (int) config('ai.purge.run_budget_seconds') * 1_000_000_000;
        $timeoutMs = (int) config('ai.purge.batch_statement_timeout_ms');
        $started = $this->clock->nowNs();
        $deleted = 0;

        try {
            while ($this->clock->nowNs() - $started < $budgetNs) {
                $count = $this->drafts->deleteBatch($batch, $timeoutMs);
                $deleted += $count;
                if ($count < $batch) {
                    break;
                }
            }
        } catch (Throwable $e) {
            Log::error('ai_drafts.purge.failed', ['deleted' => $deleted]);
            throw $e;
        }

        Cache::forever(self::HEARTBEAT_KEY, ['completed_at' => $this->drafts->nowEpoch(), 'deleted' => $deleted]);
        Log::info('ai_drafts.purge.completed', ['deleted' => $deleted]);

        return $deleted;
    }
}
