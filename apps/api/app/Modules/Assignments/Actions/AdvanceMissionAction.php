<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\FieldAssignmentData;
use App\Modules\Assignments\Events\AssignmentStatusChanged;
use App\Modules\Assignments\Events\FieldReportStatusChanged;
use App\Modules\Assignments\Exceptions\AssignmentNotActive;
use App\Modules\Assignments\Queries\AssignmentQuery;
use App\Modules\Assignments\Queries\AssignmentWorkflowQuery;
use App\Modules\Notifications\Actions\CreateNotificationAction;
use App\Modules\Notifications\DTOs\NewNotificationData;
use App\Modules\Notifications\Enums\NotificationText;
use App\Modules\Notifications\Enums\NotificationType;
use App\Modules\Operations\Events\ReporterReportStatusChanged;
use App\Modules\Operations\Events\ReportStatusChanged;
use App\Support\Exceptions\InvalidStateTransition;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;

/**
 * FR-032 / FR-038, transition rows 3–5 and STATE_TRANSITIONS §2.3 (S7-D8): one mission step on an assignment of
 * the caller's unit. Mission status + stage time, report status, timeline (`changed_by` = representative) and the
 * reporter's `status_update` commit together; the events follow the commit. Shared by the three single-step
 * Actions (`MarkEnRouteAction`, `MarkOnSiteAction`, `MarkMissionCompletedAction`).
 */
final readonly class AdvanceMissionAction
{
    /** to => [expected predecessor, stage column, reporter text] */
    private const STEPS = [
        'en_route' => ['assigned', 'en_route_at', NotificationText::StatusEnRoute],
        'on_site' => ['en_route', 'on_site_at', NotificationText::StatusOnSite],
        'mission_completed' => ['on_site', 'completed_at', NotificationText::StatusMissionCompleted],
    ];

    public function __construct(
        private ResolveCallerFieldUnitAction $unit,
        private AssignmentWorkflowQuery $workflow,
        private AssignmentQuery $assignments,
        private CreateNotificationAction $notify,
    ) {}

    /** @return array{assignment: FieldAssignmentData, report_status: string} */
    public function handle(string $userId, string $assignmentId, string $to): array
    {
        [$from, $column, $text] = self::STEPS[$to];
        $unitId = $this->unit->handle($userId);

        return DB::transaction(function () use ($userId, $assignmentId, $to, $from, $column, $text, $unitId): array {
            $seen = $this->workflow->find($assignmentId);
            if ($seen === null || $seen->fieldUnitId !== $unitId) {
                throw new ModelNotFoundException;
            }
            // Lock order report → assignment (S7-D2), then re-read both under the locks.
            $report = $this->workflow->lockReport($seen->reportId) ?? throw new ModelNotFoundException;
            $assignment = $this->workflow->lock($seen->id) ?? throw new ModelNotFoundException;
            if ($assignment->missionStatus === 'cancelled') {
                throw new AssignmentNotActive;
            }
            if ($assignment->missionStatus !== $from || $report->status !== $from) {
                throw new InvalidStateTransition;
            }

            $at = CarbonImmutable::now();
            $this->workflow->advance($assignment->id, $to, $column, $at);
            $this->workflow->changeReportStatus($report->id, $to, $userId, null, $at);
            $this->notify->handle(new NewNotificationData(
                userId: $report->reporterId,
                type: NotificationType::StatusUpdate,
                title: $text->title(),
                body: $text->body(),
                reportId: $report->id,
            ));

            $changedAt = $at->toIso8601ZuluString();
            event(new ReportStatusChanged($report->id, $to, $from, $changedAt, 'Field Unit Representative', $report->severity, $report->location));
            event(new ReporterReportStatusChanged($report->reporterId, $report->id, $to, $changedAt));
            event(new AssignmentStatusChanged($unitId, $assignment->id, $report->id, $to, $changedAt, $to));
            event(new FieldReportStatusChanged($unitId, $report->id, $assignment->id, $to, $from, $changedAt));

            $updated = $this->assignments->fieldSummary($assignment->id, $unitId) ?? throw new ModelNotFoundException;

            return ['assignment' => $updated, 'report_status' => $to];
        });
    }
}
