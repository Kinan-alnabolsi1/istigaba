<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\Events\AssignmentStatusChanged;
use App\Modules\Assignments\Events\FieldReportStatusChanged;
use App\Modules\Assignments\Queries\AssignmentWorkflowQuery;
use App\Modules\Notifications\Enums\NotificationText;
use Carbon\CarbonImmutable;

/**
 * D-03 (S6-D11, S7-G6): closing a report before `mission_completed` cancels its active assignment and tells the
 * unit. Runs inside `CloseReportAction`'s transaction, after that action locked the report row (lock order
 * report → assignment, S7-D2). A `mission_completed` assignment is terminal and stays as it is.
 */
final readonly class CancelActiveAssignmentForClosureAction
{
    private const CANCELLABLE = ['assigned', 'en_route', 'on_site'];

    public function __construct(
        private AssignmentWorkflowQuery $workflow,
        private NotifyUnitRepresentativesAction $notifyUnit,
    ) {}

    /** @return string|null the cancelled assignment id, for the `report.close` audit row */
    public function handle(string $reportId, string $previousReportStatus, CarbonImmutable $at): ?string
    {
        $active = $this->workflow->lockActive($reportId);
        if ($active === null || ! in_array($active->missionStatus, self::CANCELLABLE, true)) {
            return null;
        }

        $this->workflow->cancel($active->id, $at);
        $this->notifyUnit->handle($active->fieldUnitId, NotificationText::UnitMissionClosed, $reportId);
        $stageAt = $at->toIso8601ZuluString();
        event(new AssignmentStatusChanged($active->fieldUnitId, $active->id, $reportId, 'cancelled', $stageAt, 'closed'));
        event(new FieldReportStatusChanged($active->fieldUnitId, $reportId, $active->id, 'closed', $previousReportStatus, $stageAt));

        return $active->id;
    }
}
