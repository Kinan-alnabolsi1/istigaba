<?php

namespace App\Modules\AiDrafts\Queries;

use Illuminate\Database\Connection;
use Illuminate\Support\Facades\DB;

/**
 * R-PURGE / R-MON storage access (S8 §3.10). Eligible = `pending_review`, `edited` or `cancelled` with
 * `expires_at <= now()` (database clock); confirmed drafts are excluded twice (status and `expires_at IS NULL`).
 */
final readonly class AiDraftPurgeQuery
{
    private const ELIGIBLE = "status IN ('pending_review', 'edited', 'cancelled') AND expires_at IS NOT NULL AND expires_at <= now()";

    public function __construct(private ?string $connection = null) {}

    /**
     * One batch in its own transaction: oldest expiry first, rows locked by another transaction skipped
     * (a confirm in progress), the DELETE bounded by its own statement timeout.
     */
    public function deleteBatch(int $size, int $statementTimeoutMs): int
    {
        return $this->db()->transaction(function (Connection $db) use ($size, $statementTimeoutMs): int {
            $db->statement('SET LOCAL statement_timeout = '.max(1, $statementTimeoutMs));

            return $db->delete(
                'DELETE FROM ai_extractions WHERE id IN (
                    SELECT id FROM ai_extractions WHERE '.self::ELIGIBLE.' ORDER BY expires_at LIMIT ? FOR UPDATE SKIP LOCKED
                )',
                [$size],
            );
        });
    }

    /** @return array{oldest_age_s: float, count: int, now_epoch: float} */
    public function eligibleStats(): array
    {
        $row = $this->db()->selectOne(
            'SELECT COALESCE(EXTRACT(EPOCH FROM now() - min(expires_at)), 0) AS oldest, count(*) AS n,
                    EXTRACT(EPOCH FROM now()) AS now_epoch
             FROM ai_extractions WHERE '.self::ELIGIBLE,
        );

        return ['oldest_age_s' => (float) $row->oldest, 'count' => (int) $row->n, 'now_epoch' => (float) $row->now_epoch];
    }

    public function nowEpoch(): float
    {
        return (float) $this->db()->scalar('SELECT EXTRACT(EPOCH FROM now())');
    }

    private function db(): Connection
    {
        return DB::connection($this->connection);
    }
}
