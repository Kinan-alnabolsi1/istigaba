<?php

namespace App\Modules\Operations\Actions;

use App\Modules\Assignments\Actions\CancelActiveAssignmentForClosureAction;
use App\Modules\Audit\Actions\RecordAuditEntryAction;
use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\Enums\AuditAction;
use App\Modules\Notifications\Actions\CreateNotificationAction;
use App\Modules\Notifications\DTOs\NewNotificationData;
use App\Modules\Notifications\Enums\NotificationText;
use App\Modules\Notifications\Enums\NotificationType;
use App\Modules\Operations\DTOs\OperationsReportData;
use App\Modules\Operations\Events\ReporterReportStatusChanged;
use App\Modules\Operations\Events\ReportStatusChanged;
use App\Modules\Operations\Exceptions\ReportAlreadyClosed;
use App\Modules\Operations\Queries\OperationsReportQuery;
use App\Modules\Operations\Queries\ReportWorkflowQuery;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;

/**
 * FR-028, transition rows 6 and 7 (S6-D13): close from any non-closed state with a mandatory reason. Report,
 * timeline, `report.close` audit row and the reporter's `closure` notification (body = reason, D-26) commit
 * together; a failed audit write rolls everything back (H4). D-03 (S7): an active assignment that is not yet
 * `mission_completed` is cancelled in the same transaction and its unit is told; the audit row names it.
 */
final readonly class CloseReportAction
{
    public function __construct(
        private ReportWorkflowQuery $workflow,
        private OperationsReportQuery $reports,
        private RecordAuditEntryAction $audit,
        private CreateNotificationAction $notify,
        private CancelActiveAssignmentForClosureAction $cancelAssignment,
    ) {}

    public function handle(string $reportId, string $reason, string $dispatcherId, ?string $ip): OperationsReportData
    {
        return DB::transaction(function () use ($reportId, $reason, $dispatcherId, $ip): OperationsReportData {
            $report = $this->workflow->lock($reportId) ?? throw new ModelNotFoundException;
            if ($report->status === 'closed') {
                throw new ReportAlreadyClosed;
            }

            $at = CarbonImmutable::now();
            $this->workflow->close($report->id, $reason, $dispatcherId, $at);
            $cancelled = $this->cancelAssignment->handle($report->id, $report->status, $at);
            $this->audit->handle(new AuditEntryData(
                action: AuditAction::ReportClose,
                entityType: 'report',
                entityId: $report->id,
                actorId: $dispatcherId,
                oldValue: ['status' => $report->status],
                newValue: $cancelled === null ? ['status' => 'closed'] : ['status' => 'closed', 'cancelled_assignment_id' => $cancelled],
                reason: $reason,
                ipAddress: $ip,
            ));
            $this->notify->handle(new NewNotificationData(
                userId: $report->reporterId,
                type: NotificationType::Closure,
                title: NotificationText::Closure->title(),
                body: $reason,
                reportId: $report->id,
            ));
            $changedAt = $at->toIso8601ZuluString();
            event(new ReportStatusChanged($report->id, 'closed', $report->status, $changedAt, 'Dispatcher', $report->severity, $report->location));
            event(new ReporterReportStatusChanged($report->reporterId, $report->id, 'closed', $changedAt));

            return $this->reports->find($report->id) ?? throw new ModelNotFoundException;
        });
    }
}
