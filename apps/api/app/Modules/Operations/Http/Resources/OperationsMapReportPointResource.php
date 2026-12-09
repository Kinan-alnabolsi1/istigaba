<?php

namespace App\Modules\Operations\Http\Resources;

use App\Modules\Operations\DTOs\MapReportPointData;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Contract `MapReportPoint`: id, type, severity, status, location only. */
final class OperationsMapReportPointResource extends JsonResource
{
    public function __construct(MapReportPointData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var MapReportPointData $p */
        $p = $this->resource;

        return [
            'id' => $p->id,
            'report_type' => ['id' => $p->type->id, 'category' => $p->type->category, 'name' => $p->type->name],
            'severity' => $p->severity,
            'status' => $p->status,
            'location' => $p->location,
        ];
    }
}
