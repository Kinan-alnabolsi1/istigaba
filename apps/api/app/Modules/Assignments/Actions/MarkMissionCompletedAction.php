<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\FieldAssignmentData;

/** FR-032: mission step on_site → mission_completed (row 5). */
final readonly class MarkMissionCompletedAction
{
    public function __construct(private AdvanceMissionAction $advance) {}

    /** @return array{assignment: FieldAssignmentData, report_status: string} */
    public function handle(string $userId, string $assignmentId): array
    {
        return $this->advance->handle($userId, $assignmentId, 'mission_completed');
    }
}
