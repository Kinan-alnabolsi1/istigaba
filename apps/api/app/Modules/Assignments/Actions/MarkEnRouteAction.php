<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\FieldAssignmentData;

/** FR-032: mission step assigned → en_route (row 3). */
final readonly class MarkEnRouteAction
{
    public function __construct(private AdvanceMissionAction $advance) {}

    /** @return array{assignment: FieldAssignmentData, report_status: string} */
    public function handle(string $userId, string $assignmentId): array
    {
        return $this->advance->handle($userId, $assignmentId, 'en_route');
    }
}
