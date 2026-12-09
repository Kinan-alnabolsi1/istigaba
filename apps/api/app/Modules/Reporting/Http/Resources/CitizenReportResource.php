<?php

namespace App\Modules\Reporting\Http\Resources;

use App\Modules\Reporting\DTOs\AttachmentData;
use App\Modules\Reporting\DTOs\CitizenReportData;
use App\Modules\Reporting\DTOs\TimelineEntryData;
use App\Support\Http\AttachmentDownload;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Contract `CitizenReport` (FR-007, FR-010). Owner view: no priority, assignment, staff or notes. */
final class CitizenReportResource extends JsonResource
{
    public function __construct(CitizenReportData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var CitizenReportData $report */
        $report = $this->resource;

        return [
            'id' => $report->id,
            'source' => $report->source,
            'report_type' => ['id' => $report->type->id, 'category' => $report->type->category, 'name' => $report->type->name],
            'is_anonymous' => $report->isAnonymous,
            'status' => $report->status,
            'description' => $report->description,
            'location' => $report->location,
            'location_text' => $report->locationText,
            'severity' => $report->severity,
            'created_at' => $report->createdAt->toISOString(),
            ...($report->updatedAt === null ? [] : ['updated_at' => $report->updatedAt->toISOString()]),
            ...($report->status === 'closed' ? ['close_reason' => $report->closeReason, 'closed_at' => $report->closedAt?->toISOString()] : []),
            'timeline' => array_map(static fn (TimelineEntryData $t): array => [
                'status' => $t->status,
                'changed_at' => $t->changedAt->toISOString(),
            ], $report->timeline),
            'attachments' => array_map(static fn (AttachmentData $a): array => [
                'id' => $a->id,
                'file_type' => $a->fileType,
                'mime_type' => $a->mimeType,
                'size_bytes' => $a->sizeBytes,
                'uploaded_at' => $a->uploadedAt->toISOString(),
                'download_url' => AttachmentDownload::link(AttachmentDownload::CITIZEN_ROUTE, $a->reportId, $a->id),
            ], $report->attachments),
        ];
    }
}
