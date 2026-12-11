<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\FieldActionData;
use App\Modules\Assignments\Queries\AssignmentQuery;
use App\Modules\Assignments\Queries\FieldActionQuery;
use Illuminate\Database\Eloquent\ModelNotFoundException;

/** FR-033 `listReportFieldActions`: every field action of the report across its assignments, newest first. */
final readonly class ListReportFieldActionsAction
{
    public function __construct(
        private AssignmentQuery $assignments,
        private FieldActionQuery $actions,
    ) {}

    /** @return list<FieldActionData> */
    public function handle(string $reportId): array
    {
        if (! $this->assignments->reportExists($reportId)) {
            throw new ModelNotFoundException;
        }

        return $this->actions->forReport($reportId);
    }
}
