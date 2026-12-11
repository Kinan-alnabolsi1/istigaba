<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\AssignmentData;
use App\Modules\Assignments\Queries\AssignmentQuery;
use Illuminate\Database\Eloquent\ModelNotFoundException;

/** FR-026 `listReportAssignments`: the whole history, cancelled included, newest first. Unknown report → 404. */
final readonly class ListReportAssignmentsAction
{
    public function __construct(private AssignmentQuery $assignments) {}

    /** @return list<AssignmentData> */
    public function handle(string $reportId): array
    {
        if (! $this->assignments->reportExists($reportId)) {
            throw new ModelNotFoundException;
        }

        return $this->assignments->history($reportId);
    }
}
