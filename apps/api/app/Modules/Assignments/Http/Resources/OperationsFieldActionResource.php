<?php

namespace App\Modules\Assignments\Http\Resources;

use App\Modules\Assignments\DTOs\FieldActionData;
use App\Modules\Assignments\Support\AssignmentPayload;
use App\Support\Http\AttachmentDownload;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Contract `FieldAction` for the dispatcher (listReportFieldActions). Staff identity only (the submitting
 * representative); the free text carries the D-22 residual risk.
 *
 * @property FieldActionData $resource
 */
final class OperationsFieldActionResource extends JsonResource
{
    public function __construct(FieldActionData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $a = $this->resource;

        return [
            'id' => $a->id,
            'assignment_id' => $a->assignmentId,
            'submitted_by' => ['id' => $a->submittedBy->id, 'full_name' => $a->submittedBy->fullName],
            'action_taken' => $a->actionTaken,
            'attachment_download_url' => $a->hasAttachment
                ? AttachmentDownload::signed(AttachmentDownload::OPERATIONS_FIELD_ACTION_ROUTE, ['reportId' => $a->reportId, 'fieldActionId' => $a->id])
                : null,
            'submitted_at' => AssignmentPayload::time($a->submittedAt),
        ];
    }
}
