<?php

namespace App\Modules\AiDrafts\Queries;

use App\Modules\AiDrafts\DTOs\AiDraftData;
use App\Modules\AiDrafts\Models\AiDraft;
use App\Modules\Reporting\Actions\FindReportTypeAction;

/** Builds the author's view of a draft (AiDraftData). */
final readonly class AiDraftQuery
{
    public function __construct(private FindReportTypeAction $types) {}

    public function findForAuthor(string $id, string $userId): ?AiDraftData
    {
        $draft = AiDraft::query()->whereKey($id)->where('user_id', $userId)->first();

        return $draft === null ? null : $this->toData($draft);
    }

    public function toData(AiDraft $draft): AiDraftData
    {
        return new AiDraftData(
            id: $draft->id,
            inputMode: $draft->input_mode,
            inputText: $draft->input_text,
            extractedType: $draft->extracted_type_id === null ? null : $this->types->handle($draft->extracted_type_id),
            extractedSeverity: $draft->extracted_severity,
            extractedLocationText: $draft->extracted_location_text,
            extractedDescription: $draft->extracted_description,
            isAnonymous: $draft->is_anonymous,
            status: $draft->status,
            reportId: $draft->report_id,
            confirmedAt: $draft->confirmed_at,
            createdAt: $draft->created_at,
        );
    }
}
