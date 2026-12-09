<?php

namespace App\Modules\Operations\DTOs;

use Carbon\CarbonImmutable;

/** Shared queue/map filters (FR-020). Null means "not filtered". */
final readonly class OperationsReportFilterData
{
    /**
     * @param  list<string>|null  $statuses
     * @param  array{0: float, 1: float, 2: float, 3: float}|null  $bbox  min_lon, min_lat, max_lon, max_lat
     */
    public function __construct(
        public ?array $statuses = null,
        public ?int $reportTypeId = null,
        public ?string $category = null,
        public ?string $severity = null,
        public ?string $source = null,
        public ?string $administrativeArea = null,
        public ?CarbonImmutable $createdFrom = null,
        public ?CarbonImmutable $createdTo = null,
        public ?array $bbox = null,
        public string $sort = 'priority',
        public int $page = 1,
        public int $perPage = 25,
    ) {}
}
