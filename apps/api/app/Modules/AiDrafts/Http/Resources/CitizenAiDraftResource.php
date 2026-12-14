<?php

namespace App\Modules\AiDrafts\Http\Resources;

use App\Modules\AiDrafts\DTOs\AiDraftData;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Contract `AiDraft`, for its author only (FR-016). Never a model version, confidence, expiry or user id
 * (G4, §3.9).
 */
final class CitizenAiDraftResource extends JsonResource
{
    public function __construct(AiDraftData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var AiDraftData $draft */
        $draft = $this->resource;

        return [
            'id' => $draft->id,
            'input_mode' => $draft->inputMode->value,
            'input_text' => $draft->inputText,
            'extracted_type' => $draft->extractedType === null ? null : [
                'id' => $draft->extractedType->id,
                'category' => $draft->extractedType->category,
                'name' => $draft->extractedType->name,
            ],
            'extracted_severity' => $draft->extractedSeverity,
            'extracted_location_text' => $draft->extractedLocationText,
            'extracted_description' => $draft->extractedDescription,
            'is_anonymous' => $draft->isAnonymous,
            'status' => $draft->status->value,
            'report_id' => $draft->reportId,
            'confirmed_at' => $draft->confirmedAt?->toISOString(),
            'created_at' => $draft->createdAt->toISOString(),
        ];
    }
}
