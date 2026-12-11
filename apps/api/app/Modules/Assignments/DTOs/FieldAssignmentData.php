<?php

namespace App\Modules\Assignments\DTOs;

use App\Modules\Reporting\DTOs\AttachmentData;
use App\Modules\Reporting\DTOs\ReportTypeData;
use Carbon\CarbonImmutable;

/**
 * Contract `FieldAssignmentSummary` / `FieldAssignment` (FR-031). List reads leave `reporter` null and
 * `attachments` empty; the detail read fills them. No chat, AI text, timeline notes or reporter id.
 */
final readonly class FieldAssignmentData
{
    /**
     * @param  array{latitude: float, longitude: float}|null  $location
     * @param  list<AttachmentData>  $attachments
     */
    public function __construct(
        public string $id,
        public string $reportId,
        public string $missionStatus,
        public CarbonImmutable $assignedAt,
        public ?CarbonImmutable $enRouteAt,
        public ?CarbonImmutable $onSiteAt,
        public ?CarbonImmutable $completedAt,
        public ?CarbonImmutable $cancelledAt,
        public ReportTypeData $reportType,
        public ?string $severity,
        public string $reportStatus,
        public ?string $locationText,
        public ?array $location,
        public ?string $description = null,
        public ?FieldReporterData $reporter = null,
        public array $attachments = [],
    ) {}
}
