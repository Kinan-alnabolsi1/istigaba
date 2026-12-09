<?php

namespace App\Modules\Reporting\Actions;

use App\Modules\Audit\Actions\RecordAuditEntryAction;
use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\Enums\AuditAction;
use App\Modules\Reporting\Queries\ReporterIdentityQuery;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * D-29 (S4 Q1): records a reveal attempt that did not succeed. A staff caller gets an
 * `identity.reveal_failed` audit row (report id when it is a UUID, the reason when it is a valid one, the
 * outcome code, IP). A Citizen may not be the actor of a report row (S2 Q9, H1), so a Citizen attempt is one
 * `warning` line with the user id and status only. Nothing here ever reads or stores the reporter identity.
 */
final class RecordFailedRevealAttemptAction
{
    public const MAX_REASON = 1000;

    public function __construct(
        private readonly ReporterIdentityQuery $reports,
        private readonly RecordAuditEntryAction $audit,
    ) {}

    public function handle(string $actorId, string $reportId, mixed $reason, int $status, string $outcome, ?string $ip): void
    {
        if ($this->reports->isCitizen($actorId)) {
            Log::warning('identity.reveal_failed', ['user_id' => $actorId, 'status' => $status]);

            return;
        }

        $this->audit->handle(new AuditEntryData(
            action: AuditAction::IdentityRevealFailed,
            entityType: 'report',
            entityId: Str::isUuid($reportId) ? strtolower($reportId) : null,
            actorId: $actorId,
            newValue: ['outcome' => $outcome],
            reason: $outcome === 'validation_failed' ? null : self::validReason($reason),
            ipAddress: $ip,
        ));
    }

    private static function validReason(mixed $reason): ?string
    {
        if (! is_string($reason)) {
            return null;
        }
        $trimmed = trim($reason);

        return $trimmed === '' || mb_strlen($trimmed) > self::MAX_REASON ? null : $trimmed;
    }
}
