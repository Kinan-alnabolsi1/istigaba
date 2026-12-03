<?php

namespace App\Modules\Settings\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Contract `PublicSettings` (FR-006, D-12): the whitelisted keys only, as integers, for every role.
 *
 * @property array<string, int> $resource
 */
final class PublicSettingsResource extends JsonResource
{
    /** @param array<string, int> $resource */
    public function __construct(array $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, int> */
    public function toArray(Request $request): array
    {
        return $this->resource;
    }
}
