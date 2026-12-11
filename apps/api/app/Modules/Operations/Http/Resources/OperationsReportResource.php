<?php

namespace App\Modules\Operations\Http\Resources;

use App\Modules\Operations\DTOs\OperationsReportData;
use App\Modules\Operations\DTOs\OperationsTimelineEntryData;
use App\Modules\Reporting\DTOs\AttachmentData;
use App\Support\Http\AttachmentDownload;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Contract `OperationsReport` (FR-023). No reporter identity in any nested object for anonymous reports. */
final class OperationsReportResource extends JsonResource
{
    public function __construct(OperationsReportData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var OperationsReportData $r */
        $r = $this->resource;

        return [
            ...(new OperationsReportSummaryResource($r->summary))->toArray($request),
            'description' => $r->description,
            'close_reason' => $r->closeReason,
            'closed_by' => $r->closedBy === null ? null : ['id' => $r->closedBy->id, 'full_name' => $r->closedBy->fullName],
            'closed_at' => $r->closedAt?->toISOString(),
            'timeline' => array_map(static fn (OperationsTimelineEntryData $t): array => [
                'status' => $t->status,
                'changed_at' => $t->changedAt->toISOString(),
                'changed_by_role' => $t->changedByRole,
                'changed_by' => $t->changedBy === null ? null : ['id' => $t->changedBy->id, 'full_name' => $t->changedBy->fullName],
                'note' => $t->note,
            ], $r->timeline),
            'attachments' => array_map(static fn (AttachmentData $a): array => [
                'id' => $a->id,
                'file_type' => $a->fileType,
                'mime_type' => $a->mimeType,
                'size_bytes' => $a->sizeBytes,
                'uploaded_at' => $a->uploadedAt->toISOString(),
                'download_url' => AttachmentDownload::link(AttachmentDownload::OPERATIONS_ROUTE, $a->reportId, $a->id),
            ], $r->attachments),
            'ai_extraction' => null,
            'active_assignment' => $r->activeAssignment === null ? null : [
                'id' => $r->activeAssignment->id,
                'field_unit' => ['id' => $r->activeAssignment->fieldUnitId, 'name' => $r->activeAssignment->fieldUnitName, 'unit_type' => $r->activeAssignment->fieldUnitType],
                'mission_status' => $r->activeAssignment->missionStatus,
            ],
            ...($r->updatedAt === null ? [] : ['updated_at' => $r->updatedAt->toISOString()]),
        ];
    }
}
