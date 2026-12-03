<?php

namespace App\Modules\Reporting\Http\Resources;

use App\Modules\Reporting\DTOs\ReportTypeData;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Contract `ReportType` (FR-008): the same shape for every role and for the admin writes. Reference data
 * only, no personal data.
 *
 * @property ReportTypeData $resource
 */
final class PublicReportTypeResource extends JsonResource
{
    public function __construct(ReportTypeData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->resource->id,
            'category' => $this->resource->category,
            'name' => $this->resource->name,
            'responsible_authority' => $this->resource->responsibleAuthority,
        ];
    }
}
