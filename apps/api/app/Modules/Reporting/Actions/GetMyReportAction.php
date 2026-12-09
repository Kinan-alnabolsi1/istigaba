<?php

namespace App\Modules\Reporting\Actions;

use App\Modules\Reporting\DTOs\CitizenReportData;
use App\Modules\Reporting\Queries\CitizenReportQuery;
use Illuminate\Database\Eloquent\ModelNotFoundException;

/** FR-010: one of the caller's reports with its timeline. Missing and foreign reports are the same 404. */
final readonly class GetMyReportAction
{
    public function __construct(private CitizenReportQuery $reports) {}

    public function handle(string $reporterId, string $reportId): CitizenReportData
    {
        return $this->reports->find($reporterId, $reportId) ?? throw new ModelNotFoundException;
    }
}
