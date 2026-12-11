<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\AssignmentData;
use App\Modules\Assignments\Queries\AssignmentQuery;
use Illuminate\Database\Eloquent\ModelNotFoundException;

/** FR-026 `getActiveAssignment`: the non-cancelled assignment; unknown report or none → 404. */
final readonly class GetActiveAssignmentAction
{
    public function __construct(private AssignmentQuery $assignments) {}

    public function handle(string $reportId): AssignmentData
    {
        if (! $this->assignments->reportExists($reportId)) {
            throw new ModelNotFoundException;
        }

        return $this->assignments->active($reportId) ?? throw new ModelNotFoundException;
    }
}
