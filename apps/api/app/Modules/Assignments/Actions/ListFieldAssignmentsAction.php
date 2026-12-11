<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\FieldAssignmentData;
use App\Modules\Assignments\DTOs\FieldAssignmentFilterData;
use App\Modules\Assignments\Queries\AssignmentQuery;

/** FR-031 `listFieldAssignments`: the caller's unit only (S7-G3 filters and order). */
final readonly class ListFieldAssignmentsAction
{
    public function __construct(
        private ResolveCallerFieldUnitAction $unit,
        private AssignmentQuery $assignments,
    ) {}

    /** @return array{items: list<FieldAssignmentData>, total: int} */
    public function handle(string $userId, FieldAssignmentFilterData $filters): array
    {
        return $this->assignments->fieldPage($this->unit->handle($userId), $filters);
    }
}
