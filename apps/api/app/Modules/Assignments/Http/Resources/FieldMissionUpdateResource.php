<?php

namespace App\Modules\Assignments\Http\Resources;

use App\Modules\Assignments\DTOs\FieldAssignmentData;
use App\Modules\Assignments\Support\AssignmentPayload;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Contract `MissionUpdateResult` (markEnRoute, markOnSite, markMissionCompleted).
 *
 * @property array{assignment: FieldAssignmentData, report_status: string} $resource
 */
final class FieldMissionUpdateResource extends JsonResource
{
    /** @param array{assignment: FieldAssignmentData, report_status: string} $resource */
    public function __construct(array $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'assignment' => AssignmentPayload::fieldSummary($this->resource['assignment']),
            'report_status' => $this->resource['report_status'],
        ];
    }
}
