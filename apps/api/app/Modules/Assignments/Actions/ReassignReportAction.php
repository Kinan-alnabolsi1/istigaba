<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\AssignmentResultData;
use App\Modules\Assignments\Events\FieldAssignmentCancelled;
use App\Modules\Assignments\Events\FieldAssignmentReassigned;
use App\Modules\Assignments\Events\OperationsAssignmentReassigned;
use App\Modules\Assignments\Events\ReporterAssignmentReassigned;
use App\Modules\Assignments\Exceptions\ConcurrentAssignment;
use App\Modules\Assignments\Exceptions\SameUnit;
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
 * FR-026 / D-01 / D-02, transition row 8 and STATE_TRANSITIONS §2.2 (S7-D5): from `assigned`, `en_route` or
 * `on_site`, cancel the active assignment A (kept as history) and create B for another unit; the report returns
 * to `assigned`. One transaction with the report row locked first; if anything fails A stays active.
 */
final readonly class ReassignReportAction
{
    private const ALLOWED = ['assigned', 'en_route', 'on_site'];

    public function __construct(
        private AssignmentWorkflowQuery $workflow,
        private AssignmentQuery $assignments,
        private RecordAuditEntryAction $audit,
        private CreateNotificationAction $notify,
        private NotifyUnitRepresentativesAction $notifyUnit,
        private SendToSimulatedAuthorityAction $authority,
    ) {}

    public function handle(string $reportId, int $fieldUnitId, ?string $note, string $dispatcherId, ?string $ip): AssignmentResultData
    {
        try {
            return DB::transaction(fn (): AssignmentResultData => $this->reassign($reportId, $fieldUnitId, $note, $dispatcherId, $ip));
        } catch (QueryException $e) {
            if (str_contains($e->getMessage(), AssignmentWorkflowQuery::ACTIVE_INDEX)) {
                throw new ConcurrentAssignment;
            }
            throw $e;
        }
    }

    private function reassign(string $reportId, int $fieldUnitId, ?string $note, string $dispatcherId, ?string $ip): AssignmentResultData
    {
        $report = $this->workflow->lockReport($reportId) ?? throw new ModelNotFoundException;
        if (! in_array($report->status, self::ALLOWED, true)) {
            throw new InvalidStateTransition;
        }
        if (! $this->workflow->unitExists($fieldUnitId)) {
            throw new ModelNotFoundException;
        }
        $old = $this->workflow->lockActive($report->id) ?? throw new ModelNotFoundException;
        if ($old->fieldUnitId === $fieldUnitId) {
            throw new SameUnit;
        }

        $at = CarbonImmutable::now();
        $this->workflow->cancel($old->id, $at);
        $newId = $this->workflow->insert($report->id, $fieldUnitId, $dispatcherId, $at);
        $this->workflow->changeReportStatus($report->id, 'assigned', $dispatcherId, $note, $at);
        $this->audit->handle(new AuditEntryData(
            action: AuditAction::ReportAssign,
            entityType: 'report',
            entityId: $report->id,
            actorId: $dispatcherId,
            oldValue: ['assignment_id' => $old->id, 'field_unit_id' => $old->fieldUnitId, 'mission_status' => $old->missionStatus],
            newValue: ['assignment_id' => $newId, 'field_unit_id' => $fieldUnitId],
            reason: $note,
            ipAddress: $ip,
        ));
        $this->notify->handle(new NewNotificationData(
            userId: $report->reporterId,
            type: NotificationType::Assignment,
            title: NotificationText::ReporterReassigned->title(),
            body: NotificationText::ReporterReassigned->body(),
            reportId: $report->id,
        ));
        $this->notifyUnit->handle($old->fieldUnitId, NotificationText::UnitMissionReassigned, $report->id);
        $this->notifyUnit->handle($fieldUnitId, NotificationText::UnitNewMission, $report->id);

        $cancelled = $this->assignments->operations($old->id) ?? throw new ModelNotFoundException;
        $assignment = $this->assignments->operations($newId) ?? throw new ModelNotFoundException;
        $field = $this->assignments->fieldSummary($newId, $fieldUnitId) ?? throw new ModelNotFoundException;
        $changedAt = $at->toIso8601ZuluString();
        if ($report->status !== 'assigned') {
            event(new ReportStatusChanged($report->id, 'assigned', $report->status, $changedAt, 'Dispatcher', $report->severity, $report->location));
            event(new ReporterReportStatusChanged($report->reporterId, $report->id, 'assigned', $changedAt));
        }
        event(new OperationsAssignmentReassigned($cancelled, $assignment));
        event(new FieldAssignmentCancelled($old->fieldUnitId, $old->id, $report->id, $changedAt));
        event(new FieldAssignmentReassigned($fieldUnitId, $field));
        event(new ReporterAssignmentReassigned($report->reporterId, $report->id));
        $this->authority->handle($newId);

        return new AssignmentResultData($assignment, $cancelled, 'assigned');
    }
}
