<?php

namespace App\Modules\Reporting\Http\Resources;

use App\Modules\Reporting\DTOs\AttachmentData;
use App\Modules\Reporting\DTOs\CitizenReportData;
use App\Support\Http\AttachmentDownload;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @property CitizenReportData $resource */
final class CitizenReportResource extends JsonResource
{
    public function __construct(CitizenReportData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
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
            'severity' => null,
            'created_at' => $report->createdAt->toISOString(),
            'timeline' => [['status' => $report->status, 'changed_at' => $report->changedAt->toISOString()]],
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
