<?php

namespace App\Modules\Operations\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Only aggregate dimensions or grid cells may cross this boundary. */
final class OperationsStatisticsResource extends JsonResource
{
    /** @return array<string,mixed> */
    public function toArray(Request $request): array
    {
        return array_intersect_key($this->resource, array_flip(['period', 'total_reports', 'by_status', 'by_category', 'by_source', 'by_severity', 'avg_response_time_seconds', 'confirmation_rate', 'cells', 'cell_size_m']));
    }
}
