<?php

namespace App\Modules\AiDrafts\Queries;

use App\Modules\AiDrafts\DTOs\NewAiDraftData;
use App\Modules\AiDrafts\Exceptions\AiComponentUnavailable;
use App\Support\Time\Deadline;
use Illuminate\Database\Connection;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * The draft write (S8 §3.6 DB-TO, approved): one transaction with exactly one data-modifying statement.
 *
 *   budget_ms = floor(remaining_ms) − 500; below 100 ms no transaction starts (503 + fallback, counted).
 *   BEGIN; SET LOCAL statement_timeout = min(1500, budget); SET LOCAL lock_timeout = min(500, budget);
 *   INSERT … RETURNING; COMMIT.
 *
 * 0 is never sent (it would disable the timeout). The timeouts bound the INSERT only: COMMIT is bounded by
 * neither PostgreSQL nor PDO. Any failure is logged with the pre-generated id and request id (no text) and
 * rethrown: a timeout or a lost connection is a 500 (DB-AMB option a; an unseen committed row expires).
 */
final readonly class AiDraftWriteQuery
{
    private const RESERVE_MS = 500;

    private const MIN_BUDGET_MS = 100;

    private const STATEMENT_TIMEOUT_MS = 1500;

    private const LOCK_TIMEOUT_MS = 500;

    public function __construct(private ?string $connection = null) {}

    public function insert(NewAiDraftData $draft, Deadline $deadline): void
    {
        $budget = $deadline->remainingMs() - self::RESERVE_MS;
        if ($budget < self::MIN_BUDGET_MS) {
            throw new AiComponentUnavailable(inferenceAttempted: true, reason: 'deadline_before_write');
        }
        $statementTimeout = min(self::STATEMENT_TIMEOUT_MS, $budget);
        $lockTimeout = min(self::LOCK_TIMEOUT_MS, $budget);
        $db = DB::connection($this->connection);

        try {
            $db->transaction(function (Connection $db) use ($draft, $statementTimeout, $lockTimeout): void {
                $db->statement("SET LOCAL statement_timeout = {$statementTimeout}");
                $db->statement("SET LOCAL lock_timeout = {$lockTimeout}");
                $db->insert(
                    'INSERT INTO ai_extractions (id, user_id, input_mode, input_text, extracted_type_id, extracted_severity,
                        extracted_location_text, extracted_description, is_anonymous, status, stt_model_version,
                        nlp_model_version, expires_at)
                     VALUES (?, ?, ?::input_mode, ?, ?, ?::severity_level, ?, ?, ?, \'pending_review\', ?, ?, now() + interval \'168 hours\')',
                    [
                        $draft->id, $draft->userId, $draft->inputMode->value, $draft->inputText, $draft->extractedTypeId,
                        $draft->extractedSeverity, $draft->extractedLocationText, $draft->extractedDescription,
                        $draft->isAnonymous, $draft->sttModelVersion, $draft->nlpModelVersion,
                    ],
                );
            });
        } catch (Throwable $e) {
            Log::error('ai_drafts.write_failed', [
                'draft_id' => $draft->id,
                'sqlstate' => $e instanceof QueryException ? (string) $e->getCode() : null,
            ]);
            throw $e;
        }
    }
}
