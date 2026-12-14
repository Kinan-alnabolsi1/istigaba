<?php

namespace App\Modules\AiDrafts\Http\Resources;

use App\Modules\AiDrafts\DTOs\ConfirmedAiDraftData;
use App\Modules\Reporting\DTOs\TimelineEntryData;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Contract `ConfirmAiDraftResponse` for the author: the confirmed draft and its report (`CitizenReport`).
 * An AI report has no attachments. Same report shape as Reporting's citizen resource.
 */
final class CitizenConfirmedAiDraftResource extends JsonResource
{
    public function __construct(ConfirmedAiDraftData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var ConfirmedAiDraftData $result */
        $result = $this->resource;
        $report = $result->report;

        return [
            'draft' => (new CitizenAiDraftResource($result->draft))->toArray($request),
            'report' => [
                'id' => $report->id,
                'source' => $report->source,
                'report_type' => ['id' => $report->type->id, 'category' => $report->type->category, 'name' => $report->type->name],
                'is_anonymous' => $report->isAnonymous,
                'status' => $report->status,
                'description' => $report->description,
                'location' => $report->location,
                'location_text' => $report->locationText,
                'severity' => $report->severity,
                'created_at' => $report->createdAt->toISOString(),
                ...($report->updatedAt === null ? [] : ['updated_at' => $report->updatedAt->toISOString()]),
                ...($report->status === 'closed' ? ['close_reason' => $report->closeReason, 'closed_at' => $report->closedAt?->toISOString()] : []),
                'timeline' => array_map(static fn (TimelineEntryData $t): array => [
                    'status' => $t->status,
                    'changed_at' => $t->changedAt->toISOString(),
                ], $report->timeline),
                'attachments' => [],
            ],
        ];
    }
}
