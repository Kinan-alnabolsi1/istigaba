<?php

namespace App\Modules\AiDrafts\Actions;

use App\Modules\AiDrafts\DTOs\AiDraftPurgeHealthData;
use App\Modules\AiDrafts\Queries\AiDraftPurgeQuery;
use Illuminate\Support\Facades\Cache;

/**
 * R-MON (S8 §3.10, approved). Two values, both on the database clock:
 * 1. oldest eligible age = now() − min(expires_at) over drafts the purge should already have deleted (0 if none);
 * 2. heartbeat age = now() − the last completed purge run (a missing heartbeat counts as stale).
 * BREACH when a row is ≥ 120 min past expiry; otherwise the worse of the two values decides CRITICAL (≥ 75),
 * WARNING (≥ 45) or OK. Recomputed on every check, so a fresh heartbeat never hides a breached row.
 */
final readonly class CheckAiDraftPurgeHealthAction
{
    public function __construct(private AiDraftPurgeQuery $drafts) {}

    public function handle(): AiDraftPurgeHealthData
    {
        $stats = $this->drafts->eligibleStats();
        $heartbeat = Cache::get(PurgeExpiredAiDraftsAction::HEARTBEAT_KEY);
        $completedAt = is_array($heartbeat) && is_numeric($heartbeat['completed_at'] ?? null) ? (float) $heartbeat['completed_at'] : null;
        $heartbeatAge = $completedAt === null ? null : max(0.0, $stats['now_epoch'] - $completedAt);

        return new AiDraftPurgeHealthData(
            status: $this->status($stats['oldest_age_s'], $heartbeatAge),
            oldestEligibleAgeSeconds: round($stats['oldest_age_s'], 1),
            heartbeatAgeSeconds: $heartbeatAge === null ? null : round($heartbeatAge, 1),
            eligibleCount: $stats['count'],
        );
    }

    private function status(float $oldestSeconds, ?float $heartbeatSeconds): string
    {
        $minutes = fn (string $key): float => (float) config("ai.purge.{$key}") * 60;
        if ($oldestSeconds >= $minutes('breach_minutes')) {
            return 'BREACH';
        }
        $worst = $heartbeatSeconds === null ? INF : max($oldestSeconds, $heartbeatSeconds);

        return match (true) {
            $worst >= $minutes('critical_minutes') => 'CRITICAL',
            $worst >= $minutes('warning_minutes') => 'WARNING',
            default => 'OK',
        };
    }
}
