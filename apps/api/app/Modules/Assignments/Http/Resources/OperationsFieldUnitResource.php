<?php

namespace App\Modules\Assignments\Http\Resources;

use App\Modules\Assignments\DTOs\FieldUnitData;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Contract `FieldUnit` (FR-021): the operations read (listFieldUnits, Dispatcher and Admin), reused by the
 * admin writes (D-37). The location is the unit's, never a citizen's; no user data is included.
 *
 * @property FieldUnitData $resource
 */
final class OperationsFieldUnitResource extends JsonResource
{
    public function __construct(FieldUnitData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->resource->id,
            'name' => $this->resource->name,
            'unit_type' => $this->resource->unitType,
            'availability' => $this->resource->availability,
            'location' => $this->resource->location,
            'location_updated_at' => $this->resource->locationUpdatedAt?->utc()->format('Y-m-d\TH:i:s\Z'),
        ];
    }
}
