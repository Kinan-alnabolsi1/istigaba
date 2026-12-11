<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\FieldAssignmentData;
use App\Modules\Assignments\Queries\AssignmentQuery;
use Illuminate\Database\Eloquent\ModelNotFoundException;

/** FR-031 `getFieldAssignment`: an assignment of the caller's unit (history too); any other → 404. D-19 reporter. */
final readonly class GetFieldAssignmentAction
{
    public function __construct(
        private ResolveCallerFieldUnitAction $unit,
        private AssignmentQuery $assignments,
    ) {}

    public function handle(string $userId, string $assignmentId): FieldAssignmentData
    {
        return $this->assignments->fieldDetail($assignmentId, $this->unit->handle($userId)) ?? throw new ModelNotFoundException;
    }
}
