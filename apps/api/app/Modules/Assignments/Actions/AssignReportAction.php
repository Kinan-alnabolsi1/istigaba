<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\AssignmentResultData;
use App\Modules\Assignments\Events\FieldAssignmentCreated;
use App\Modules\Assignments\Events\OperationsAssignmentCreated;
use App\Modules\Assignments\Events\ReporterAssignmentCreated;
use App\Modules\Assignments\Exceptions\ActiveAssignmentExists;
use App\Modules\Assignments\Exceptions\ConcurrentAssignment;
use App\Modules\Assignments\Queries\AssignmentQuery;
use App\Modules\Assignments\Queries\AssignmentWorkflowQuery;
use App\Modules\Audit\Actions\RecordAuditEntryAction;
use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\Enums\AuditAction;
use App\Modules\Integration\Actions\SendToSimulatedAuthorityAction;
use App\Modules\Notifications\Actions\CreateNotificationAction;
use App\Modules\Notifications\DTOs\NewNotificationData;
use App\Modules\Notifications\Enums\NotificationText;
use App\Modules\Notifications\Enums\NotificationType;
use App\Modules\Operations\Events\ReporterReportStatusChanged;
use App\Modules\Operations\Events\ReportStatusChanged;
use App\Support\Exceptions\InvalidStateTransition;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

/**
 * FR-026, transition row 2: `under_review` → `assigned` (S7-D3). Assignment, report status, timeline, audit
 * `report.assign` and the notifications (reporter + active representatives, FR-038) commit together; the events
 * and the simulated authority exchange (FR-039) follow the commit. The partial unique index is the safety net:
 * its violation is 409 `concurrent_assignment` and nothing is stored.
 */
final readonly class AssignReportAction
{
    private const HAS_ASSIGNMENT = ['assigned', 'en_route', 'on_site', 'mission_completed'];

    public function __construct(
        private AssignmentWorkflowQuery $workflow,
        private AssignmentQuery $assignments,
        private RecordAuditEntryAction $audit,
        private CreateNotificationAction $notify,
        private NotifyUnitRepresentativesAction $notifyUnit,
        private SendToSimulatedAuthorityAction $authority,
    ) {}

    public function handle(string $reportId, int $fieldUnitId, string $dispatcherId, ?string $ip): AssignmentResultData
    {
        try {
            return DB::transaction(fn (): AssignmentResultData => $this->assign($reportId, $fieldUnitId, $dispatcherId, $ip));
        } catch (QueryException $e) {
            if (str_contains($e->getMessage(), AssignmentWorkflowQuery::ACTIVE_INDEX)) {
                throw new ConcurrentAssignment;
            }
            throw $e;
        }
    }

    private function assign(string $reportId, int $fieldUnitId, string $dispatcherId, ?string $ip): AssignmentResultData
    {
        $report = $this->workflow->lockReport($reportId) ?? throw new ModelNotFoundException;
        if (in_array($report->status, self::HAS_ASSIGNMENT, true)) {
            throw new ActiveAssignmentExists;
        }
        if ($report->status !== 'under_review') {
            throw new InvalidStateTransition;
        }
        if (! $this->workflow->unitExists($fieldUnitId)) {
            throw new ModelNotFoundException;
        }
        if ($this->workflow->lockActive($report->id) !== null) {
            throw new ActiveAssignmentExists;
        }

        $at = CarbonImmutable::now();
        $assignmentId = $this->workflow->insert($report->id, $fieldUnitId, $dispatcherId, $at);
        $this->workflow->changeReportStatus($report->id, 'assigned', $dispatcherId, null, $at);
        $this->audit->handle(new AuditEntryData(
            action: AuditAction::ReportAssign,
            entityType: 'report',
            entityId: $report->id,
            actorId: $dispatcherId,
            newValue: ['assignment_id' => $assignmentId, 'field_unit_id' => $fieldUnitId],
            ipAddress: $ip,
        ));
        $this->notify->handle(new NewNotificationData(
            userId: $report->reporterId,
            type: NotificationType::Assignment,
            title: NotificationText::ReporterAssigned->title(),
            body: NotificationText::ReporterAssigned->body(),
            reportId: $report->id,
        ));
        $this->notifyUnit->handle($fieldUnitId, NotificationText::UnitNewMission, $report->id);

        $assignment = $this->assignments->operations($assignmentId) ?? throw new ModelNotFoundException;
        $field = $this->assignments->fieldSummary($assignmentId, $fieldUnitId) ?? throw new ModelNotFoundException;
        $changedAt = $at->toIso8601ZuluString();
        event(new ReportStatusChanged($report->id, 'assigned', $report->status, $changedAt, 'Dispatcher', $report->severity, $report->location));
        event(new ReporterReportStatusChanged($report->reporterId, $report->id, 'assigned', $changedAt));
        event(new OperationsAssignmentCreated($assignment));
        event(new FieldAssignmentCreated($fieldUnitId, $field));
        event(new ReporterAssignmentCreated($report->reporterId, $report->id));
        $this->authority->handle($assignmentId);

        return new AssignmentResultData($assignment, null, 'assigned');
    }
}
