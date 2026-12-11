<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\FieldAssignmentData;

/** FR-032: mission step en_route → on_site (row 4). */
final readonly class MarkOnSiteAction
{
    public function __construct(private AdvanceMissionAction $advance) {}

    /** @return array{assignment: FieldAssignmentData, report_status: string} */
    public function handle(string $userId, string $assignmentId): array
    {
        return $this->advance->handle($userId, $assignmentId, 'on_site');
    }
}
