<?php

namespace App\Modules\Assignments\Http\Resources;

use App\Modules\Assignments\DTOs\FieldAssignmentData;
use App\Modules\Assignments\DTOs\FieldReporterData;
use App\Modules\Assignments\Support\AssignmentPayload;
use App\Modules\Reporting\DTOs\AttachmentData;
use App\Support\Http\AttachmentDownload;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Contract `FieldAssignment` (getFieldAssignment). D-19: an identified reporter is a display name only; an
 * anonymous one the fixed label. No chat, AI text, timeline notes, reporter id, phone or email (H1).
 *
 * @property FieldAssignmentData $resource
 */
final class FieldAssignmentResource extends JsonResource
{
    public function __construct(FieldAssignmentData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $a = $this->resource;
        $reporter = $a->reporter ?? new FieldReporterData(true, FieldReporterData::ANONYMOUS_LABEL);

        return [
            ...AssignmentPayload::fieldSummary($a),
            'en_route_at' => AssignmentPayload::time($a->enRouteAt),
            'on_site_at' => AssignmentPayload::time($a->onSiteAt),
            'reporter' => ['is_anonymous' => $reporter->isAnonymous, 'display_name' => $reporter->displayName],
            'description' => $a->description,
            'attachments' => array_map(static fn (AttachmentData $f): array => [
                'id' => $f->id,
                'file_type' => $f->fileType,
                'mime_type' => $f->mimeType,
                'size_bytes' => $f->sizeBytes,
                'uploaded_at' => $f->uploadedAt->toISOString(),
                'download_url' => AttachmentDownload::signed(AttachmentDownload::FIELD_REPORT_ROUTE, ['assignmentId' => $a->id, 'attachmentId' => $f->id]),
            ], $a->attachments),
        ];
    }
}
