<?php

namespace App\Modules\Operations\DTOs;

use App\Modules\Reporting\DTOs\AttachmentData;
use Carbon\CarbonImmutable;

/** Contract `OperationsReport` (FR-023). AI extraction arrives in S8; the active assignment since S7. */
final readonly class OperationsReportData
{
    /**
     * @param  list<OperationsTimelineEntryData>  $timeline
     * @param  list<AttachmentData>  $attachments
     */
    public function __construct(
        public OperationsReportSummaryData $summary,
        public ?string $description,
        public ?string $closeReason,
        public ?StaffRefData $closedBy,
        public ?CarbonImmutable $closedAt,
        public array $timeline,
        public array $attachments,
        public ?CarbonImmutable $updatedAt,
        public ?ActiveAssignmentRefData $activeAssignment = null,
    ) {}
}
