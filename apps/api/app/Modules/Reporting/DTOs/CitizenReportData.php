<?php

namespace App\Modules\Reporting\DTOs;

use Carbon\CarbonImmutable;

/** Contract `CitizenReport`: the owner's view. No priority, assignment or staff data. */
final readonly class CitizenReportData
{
    /**
     * @param  array{latitude: float, longitude: float}|null  $location
     * @param  list<TimelineEntryData>  $timeline
     * @param  list<AttachmentData>  $attachments
     */
    public function __construct(
        public string $id,
        public ReportTypeData $type,
        public string $source,
        public string $status,
        public bool $isAnonymous,
        public ?string $description,
        public ?array $location,
        public ?string $locationText,
        public CarbonImmutable $createdAt,
        public array $timeline,
        public array $attachments = [],
        public ?string $severity = null,
        public ?string $closeReason = null,
        public ?CarbonImmutable $closedAt = null,
        public ?CarbonImmutable $updatedAt = null,
    ) {}
}
