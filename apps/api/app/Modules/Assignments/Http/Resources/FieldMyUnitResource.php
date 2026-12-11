<?php

namespace App\Modules\Assignments\Http\Resources;

use App\Modules\Assignments\DTOs\FieldUnitData;
use App\Modules\Assignments\Support\AssignmentPayload;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Contract `FieldUnit` for the representative's own unit (getMyFieldUnit, updateMyFieldUnit).
 *
 * @property FieldUnitData $resource
 */
final class FieldMyUnitResource extends JsonResource
{
    public function __construct(FieldUnitData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return AssignmentPayload::unit($this->resource);
    }
}
