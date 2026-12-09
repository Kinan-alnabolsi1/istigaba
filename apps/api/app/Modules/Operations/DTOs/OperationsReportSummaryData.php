<?php

namespace App\Modules\Operations\DTOs;

use App\Modules\Reporting\DTOs\ReportTypeData;
use Carbon\CarbonImmutable;

/** Contract `OperationsReportSummary` (FR-019, FR-020, FR-022). */
final readonly class OperationsReportSummaryData
{
    /** @param array{latitude: float, longitude: float}|null $location */
    public function __construct(
        public string $id,
        public string $source,
        public ReportTypeData $type,
        public OperationsReporterData $reporter,
        public ?string $severity,
        public ?float $priorityScore,
        public string $status,
        public ?string $administrativeArea,
        public ?array $location,
        public ?string $locationText,
        public CarbonImmutable $createdAt,
    ) {}
}
