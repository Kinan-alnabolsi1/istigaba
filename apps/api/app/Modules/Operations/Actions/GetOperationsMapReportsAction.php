<?php

namespace App\Modules\Operations\Actions;

use App\Modules\Operations\DTOs\MapReportPointData;
use App\Modules\Operations\DTOs\OperationsReportFilterData;
use App\Modules\Operations\Queries\OperationsReportQuery;

/** FR-019: reporter-free map points. Reports without a location are omitted. */
final readonly class GetOperationsMapReportsAction
{
    public function __construct(private OperationsReportQuery $reports) {}

    /** @return list<MapReportPointData> */
    public function handle(OperationsReportFilterData $filters): array
    {
        return $this->reports->points($filters);
    }
}
