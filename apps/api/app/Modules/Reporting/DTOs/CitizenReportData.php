<?php

namespace App\Modules\Reporting\DTOs;

use Carbon\CarbonImmutable;

/** The owner-facing snapshot returned by manual creation. */
final readonly class CitizenReportData
{
    /**
     * @param  array{latitude: float, longitude: float}|null  $location
     * @param  list<AttachmentData>  $attachments
     */
    public function __construct(
        public string $id,
        public ReportTypeData $type,
        public string $source,
        public string $status,
        public bool $isAnonymous,
        public string $description,
        public ?array $location,
        public ?string $locationText,
        public CarbonImmutable $createdAt,
        public CarbonImmutable $changedAt,
        public array $attachments = [],
    ) {}
}
