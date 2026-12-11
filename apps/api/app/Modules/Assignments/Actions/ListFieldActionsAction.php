<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\FieldActionData;
use App\Modules\Assignments\Queries\AssignmentQuery;
use App\Modules\Assignments\Queries\FieldActionQuery;
use Illuminate\Database\Eloquent\ModelNotFoundException;

/** FR-033 `listFieldActions`: actions of an assignment of the caller's unit, newest first. */
final readonly class ListFieldActionsAction
{
    public function __construct(
        private ResolveCallerFieldUnitAction $unit,
        private AssignmentQuery $assignments,
        private FieldActionQuery $actions,
    ) {}

    /** @return list<FieldActionData> */
    public function handle(string $userId, string $assignmentId): array
    {
        $assignment = $this->assignments->fieldSummary($assignmentId, $this->unit->handle($userId)) ?? throw new ModelNotFoundException;

        return $this->actions->forAssignment($assignment->id);
    }
}
