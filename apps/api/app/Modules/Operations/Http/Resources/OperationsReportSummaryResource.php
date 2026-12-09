<?php

namespace App\Modules\Operations\Http\Resources;

use App\Modules\Operations\DTOs\OperationsReportSummaryData;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Contract `OperationsReportSummary`. Anonymous reporter is the fixed `ReporterAnonymous` shape (H1). */
final class OperationsReportSummaryResource extends JsonResource
{
    public const ANONYMOUS_REPORTER = ['is_anonymous' => true, 'display_name' => 'Anonymous Reporter'];

    public function __construct(OperationsReportSummaryData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var OperationsReportSummaryData $r */
        $r = $this->resource;

        return [
            'id' => $r->id,
            'source' => $r->source,
            'report_type' => ['id' => $r->type->id, 'category' => $r->type->category, 'name' => $r->type->name],
            'reporter' => $r->reporter->isAnonymous
                ? self::ANONYMOUS_REPORTER
                : ['is_anonymous' => false, 'display_name' => (string) $r->reporter->displayName, 'phone' => $r->reporter->phone],
            'severity' => $r->severity,
            'priority_score' => $r->priorityScore,
            'status' => $r->status,
            'administrative_area' => $r->administrativeArea,
            'location' => $r->location,
            'location_text' => $r->locationText,
            ...($r->status === 'closed' ? [] : ['waiting_seconds' => max(0, (int) $r->createdAt->diffInSeconds(now(), true))]),
            'created_at' => $r->createdAt->toISOString(),
        ];
    }
}
