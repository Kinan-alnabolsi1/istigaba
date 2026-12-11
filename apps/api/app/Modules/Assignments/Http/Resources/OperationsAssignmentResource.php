<?php

namespace App\Modules\Assignments\Http\Resources;

use App\Modules\Assignments\DTOs\AssignmentData;
use App\Modules\Assignments\Support\AssignmentPayload;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Contract `Assignment` (FR-026), dispatcher audience: unit and the assigning staff member, nothing about the
 * reporter. Same shape as the operations events (AssignmentPayload).
 *
 * @property AssignmentData $resource
 */
final class OperationsAssignmentResource extends JsonResource
{
    public function __construct(AssignmentData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return AssignmentPayload::operations($this->resource);
    }
}
