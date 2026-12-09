<?php

namespace App\Modules\Reporting\Actions;

use App\Modules\Audit\Actions\RecordAuditEntryAction;
use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\DTOs\RecordedAuditEntryData;
use App\Modules\Audit\Enums\AuditAction;
use App\Modules\Reporting\DTOs\RevealedIdentityData;
use App\Modules\Reporting\Exceptions\ReportNotAnonymous;
use App\Modules\Reporting\Exceptions\RevealNotRecorded;
use App\Modules\Reporting\Queries\ReporterIdentityQuery;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

/**
 * revealAnonymousReporterIdentity (FR-037, FR-009, H1, H4). One transaction: check the report is anonymous,
 * write the `identity.reveal` audit row (actor, report, reason, IP; never the identity), then read the
 * identity. If the audit row cannot be written, nothing is read or returned.
 */
final class RevealReporterIdentityAction
{
    public function __construct(
        private readonly ReporterIdentityQuery $reports,
        private readonly RecordAuditEntryAction $audit,
    ) {}

    public function handle(string $reportId, string $reason, string $actorId, ?string $ip): RevealedIdentityData
    {
        return DB::transaction(function () use ($reportId, $reason, $actorId, $ip): RevealedIdentityData {
            $target = $this->reports->target($reportId) ?? throw new ModelNotFoundException;
            if (! $target->isAnonymous) {
                throw new ReportNotAnonymous;
            }

            $recorded = $this->record($target->reportId, $reason, $actorId, $ip);

            $identity = $this->reports->identity($target->reporterId)
                ?? throw new \LogicException('An anonymous report has no reporter row.');

            return new RevealedIdentityData(
                reportId: $target->reportId,
                reporterId: $target->reporterId,
                fullName: $identity['full_name'],
                email: $identity['email'],
                phone: $identity['phone'],
                revealedAt: $recorded->createdAt,
                auditLogId: $recorded->id,
            );
        });
    }

    private function record(string $reportId, string $reason, string $actorId, ?string $ip): RecordedAuditEntryData
    {
        try {
            return $this->audit->handle(new AuditEntryData(
                action: AuditAction::IdentityReveal,
                entityType: 'report',
                entityId: $reportId,
                actorId: $actorId,
                reason: $reason,
                ipAddress: $ip,
            ));
        } catch (QueryException) {
            throw new RevealNotRecorded;
        }
    }
}
