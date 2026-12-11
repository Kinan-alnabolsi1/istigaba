<?php

namespace App\Modules\Assignments\Http\Resources;

use App\Modules\Assignments\DTOs\FieldAssignmentData;
use App\Modules\Assignments\Support\AssignmentPayload;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Contract `FieldAssignmentSummary` (listFieldAssignments): no reporter object at all.
 *
 * @property FieldAssignmentData $resource
 */
final class FieldAssignmentSummaryResource extends JsonResource
{
    public function __construct(FieldAssignmentData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return AssignmentPayload::fieldSummary($this->resource);
    }
}
