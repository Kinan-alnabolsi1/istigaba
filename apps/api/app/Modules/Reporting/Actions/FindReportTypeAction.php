<?php

namespace App\Modules\Reporting\Actions;

use App\Modules\Reporting\DTOs\ReportTypeData;
use App\Modules\Reporting\Queries\ReportTypeQuery;

/** One report type by id, for other modules (S6 operator edit, FR-024). */
final readonly class FindReportTypeAction
{
    public function __construct(private ReportTypeQuery $types) {}

    public function handle(int $id): ?ReportTypeData
    {
        return $this->types->find($id);
    }
}
