<?php

namespace App\Modules\Operations\DTOs;

use App\Modules\Reporting\DTOs\ReportTypeData;

/** Contract `MapReportPoint`: no reporter data of any kind (FR-019). */
final readonly class MapReportPointData
{
    /** @param array{latitude: float, longitude: float} $location */
    public function __construct(
        public string $id,
        public ReportTypeData $type,
        public ?string $severity,
        public string $status,
        public array $location,
    ) {}
}
