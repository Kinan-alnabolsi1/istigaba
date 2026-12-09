<?php

namespace App\Modules\Reporting\Http\Resources;

use App\Modules\Reporting\DTOs\CitizenReportSummaryData;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Contract `CitizenReportSummary` (FR-010). */
final class CitizenReportSummaryResource extends JsonResource
{
    public function __construct(CitizenReportSummaryData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var CitizenReportSummaryData $report */
        $report = $this->resource;

        return [
            'id' => $report->id,
            'source' => $report->source,
            'report_type' => ['id' => $report->type->id, 'category' => $report->type->category, 'name' => $report->type->name],
            'is_anonymous' => $report->isAnonymous,
            'status' => $report->status,
            'location_text' => $report->locationText,
            'created_at' => $report->createdAt->toISOString(),
            ...($report->updatedAt === null ? [] : ['updated_at' => $report->updatedAt->toISOString()]),
        ];
    }
}
