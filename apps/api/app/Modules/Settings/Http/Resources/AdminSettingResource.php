<?php

namespace App\Modules\Settings\Http\Resources;

use App\Modules\Settings\DTOs\SettingData;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Contract `Setting` (FR-036), System Administrator only. `updated_by` is a StaffRef (id, full name).
 *
 * @property SettingData $resource
 */
final class AdminSettingResource extends JsonResource
{
    public function __construct(SettingData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'key' => $this->resource->key,
            'value' => $this->resource->value,
            'description' => $this->resource->description,
            'updated_by' => $this->resource->updatedBy,
            'updated_at' => $this->resource->updatedAt->utc()->format('Y-m-d\TH:i:s\Z'),
        ];
    }
}
