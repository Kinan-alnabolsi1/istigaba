<?php

namespace App\Modules\Reporting\DTOs;

use Carbon\CarbonImmutable;

/** Contract `CitizenReportSummary` (FR-010): the caller's own report in a list. */
final readonly class CitizenReportSummaryData
{
    public function __construct(
        public string $id,
        public ReportTypeData $type,
        public string $source,
        public string $status,
        public bool $isAnonymous,
        public ?string $locationText,
        public CarbonImmutable $createdAt,
        public ?CarbonImmutable $updatedAt,
    ) {}
}
