<?php

namespace App\Modules\Reporting\Actions;

use App\Modules\Reporting\DTOs\CitizenReportSummaryData;
use App\Modules\Reporting\DTOs\MyReportsFilterData;
use App\Modules\Reporting\Queries\CitizenReportQuery;

/** FR-010: the caller's own reports, anonymous ones included, newest first by default. */
final readonly class ListMyReportsAction
{
    public function __construct(private CitizenReportQuery $reports) {}

    /** @return array{items: list<CitizenReportSummaryData>, total: int} */
    public function handle(string $reporterId, MyReportsFilterData $filters): array
    {
        return $this->reports->page($reporterId, $filters->statuses, $filters->source, $filters->oldestFirst, $filters->page, $filters->perPage);
    }
}
