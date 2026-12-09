<?php

namespace App\Modules\Operations\Actions;

use App\Modules\Operations\DTOs\OperationsReportFilterData;
use App\Modules\Operations\DTOs\OperationsReportSummaryData;
use App\Modules\Operations\Queries\OperationsReportQuery;

/** FR-019, FR-020, FR-022: the dispatcher queue. Read only. */
final readonly class ListOperationsReportsAction
{
    public function __construct(private OperationsReportQuery $reports) {}

    /** @return array{items: list<OperationsReportSummaryData>, total: int} */
    public function handle(OperationsReportFilterData $filters): array
    {
        return $this->reports->page($filters);
    }
}
