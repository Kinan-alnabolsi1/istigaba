<?php

namespace App\Modules\Operations\DTOs;

use App\Modules\Reporting\DTOs\AttachmentData;
use Carbon\CarbonImmutable;

/** Contract `OperationsReport` (FR-023). AI extraction (S8) and assignment (S7) are not part of S3. */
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
    ) {}
}
