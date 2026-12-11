<?php

namespace App\Modules\Assignments\Http\Resources;

use App\Modules\Assignments\DTOs\AssignmentResultData;
use App\Modules\Assignments\Support\AssignmentPayload;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Contract `AssignmentResult` (assignReport, reassignReport).
 *
 * @property AssignmentResultData $resource
 */
final class OperationsAssignmentResultResource extends JsonResource
{
    public function __construct(AssignmentResultData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'assignment' => AssignmentPayload::operations($this->resource->assignment),
            'cancelled_assignment' => $this->resource->cancelledAssignment === null ? null : AssignmentPayload::operations($this->resource->cancelledAssignment),
            'report_status' => $this->resource->reportStatus,
        ];
    }
}
