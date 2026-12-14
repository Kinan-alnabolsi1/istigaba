<?php

namespace App\Modules\AiDrafts\Queries;

use App\Modules\AiDrafts\DTOs\AiDraftData;
use App\Modules\AiDrafts\DTOs\OperationsAiExtractionData;
use App\Modules\AiDrafts\Models\AiDraft;
use App\Modules\Reporting\Actions\FindReportTypeAction;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * The author's drafts. R-READ: a draft whose `expires_at` has passed (database clock) is treated as gone
 * even before the purge deletes it. R-WRITE: only applyCitizenWrite() moves `expires_at`.
 */
final readonly class AiDraftQuery
{
    public function __construct(private FindReportTypeAction $types) {}

    public function findForAuthor(string $id, string $userId): ?AiDraftData
    {
        $draft = $this->visibleForAuthor($id, $userId)?->first();

        return $draft === null ? null : $this->toData($draft);
    }

    /** Row-locked (FOR UPDATE) for a state change; null when missing, foreign or expired. */
    public function lockForAuthor(string $id, string $userId): ?AiDraft
    {
        return $this->visibleForAuthor($id, $userId)?->lockForUpdate()->first();
    }

    /**
     * A successful citizen write (update, first cancel): the given columns plus `expires_at` =
     * database now() + 168 h.
     *
     * @param  array<string, mixed>  $columns
     */
    public function applyCitizenWrite(string $id, array $columns): void
    {
        $hours = (int) config('ai.retention_hours');
        AiDraft::query()->whereKey($id)->update($columns + [
            'expires_at' => DB::raw("now() + make_interval(hours => {$hours})"),
        ]);
    }

    /** Confirmation: permanent from now on (expires_at NULL, R-RET), linked to its report. */
    public function markConfirmed(string $id, string $reportId): void
    {
        AiDraft::query()->whereKey($id)->update([
            'status' => 'confirmed',
            'report_id' => $reportId,
            'confirmed_at' => DB::raw('now()'),
            'expires_at' => null,
        ]);
    }

    public function isConfirmedForAuthor(string $id, string $userId): bool
    {
        return Str::isUuid($id)
            && AiDraft::query()->whereKey($id)->where('user_id', $userId)->where('status', 'confirmed')->exists();
    }

    /** The confirmed draft behind a report (one-to-one, `report_id` unique), projected for operators (Q9). */
    public function operationsExtraction(string $reportId): ?OperationsAiExtractionData
    {
        if (! Str::isUuid($reportId)) {
            return null;
        }
        $draft = AiDraft::query()->where('report_id', $reportId)->where('status', 'confirmed')->first();

        return $draft === null ? null : new OperationsAiExtractionData(
            inputMode: $draft->input_mode,
            extractedType: $draft->extracted_type_id === null ? null : $this->types->handle($draft->extracted_type_id),
            extractedSeverity: $draft->extracted_severity,
            extractedLocationText: $draft->extracted_location_text,
            extractedDescription: $draft->extracted_description,
        );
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

    /** @return Builder<AiDraft>|null */
    private function visibleForAuthor(string $id, string $userId): ?Builder
    {
        if (! Str::isUuid($id)) {
            return null;
        }

        return AiDraft::query()
            ->whereKey($id)
            ->where('user_id', $userId)
            ->where(fn (Builder $q) => $q->whereNull('expires_at')->orWhereRaw('expires_at > now()'));
    }
}
