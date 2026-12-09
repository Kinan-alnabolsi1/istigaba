<?php

namespace App\Modules\Operations\Actions;

use App\Modules\Operations\DTOs\OperationsReportData;
use App\Modules\Operations\Queries\OperationsReportQuery;
use Illuminate\Database\Eloquent\ModelNotFoundException;

/** FR-023: report detail. A safe read: it never starts a review or writes a timeline row. */
final readonly class GetOperationsReportAction
{
    public function __construct(private OperationsReportQuery $reports) {}

    public function handle(string $reportId): OperationsReportData
    {
        return $this->reports->find($reportId) ?? throw new ModelNotFoundException;
    }
}
