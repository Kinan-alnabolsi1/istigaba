<?php

namespace App\Modules\AiDrafts\Actions;

use App\Modules\AiDrafts\DTOs\ConfirmedAiDraftData;
use App\Modules\AiDrafts\Enums\AiDraftStatus;
use App\Modules\AiDrafts\Exceptions\ReportTypeRequired;
use App\Modules\AiDrafts\Models\AiDraft;
use App\Modules\AiDrafts\Queries\AiDraftQuery;
use App\Modules\AiDrafts\Services\AiDraftTransitions;
use App\Modules\Reporting\Actions\CreateAiBotReportAction;
use App\Modules\Reporting\Actions\FindReportTypeAction;
use App\Modules\Reporting\Actions\GetMyReportAction;
use App\Modules\Reporting\DTOs\AiBotReportData;
use App\Modules\Reporting\Enums\SeededReportType;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use RuntimeException;

/**
 * confirmAiDraft (FR-017, FR-009): the only way an AI-assisted report is created (H5). One transaction with
 * a row lock on the draft:
 * - missing, foreign or expired (checked after the lock, R-READ) → 404;
 * - already confirmed → replay: 200 with the same report, nothing created;
 * - cancelled → 409; no type → 422 `report_type_required`; SOS → 422 (D-25);
 *   a stored description over 4000 code points → 422 `errors.extracted_description` (L-5);
 * - otherwise the ai_bot report (Reporting), then the draft becomes `confirmed` with `report_id`,
 *   `confirmed_at` and `expires_at = NULL` (permanent, R-RET).
 * The report's description is the draft's description at this moment (T5).
 */
final readonly class ConfirmAiDraftAction
{
    private const MAX_DESCRIPTION = 4000;

    public function __construct(
        private AiDraftQuery $drafts,
        private AiDraftTransitions $transitions,
        private FindReportTypeAction $types,
        private CreateAiBotReportAction $reports,
        private GetMyReportAction $myReports,
    ) {}

    /** @param  array{latitude: float, longitude: float}|null  $location */
    public function handle(string $userId, string $draftId, ?array $location): ConfirmedAiDraftData
    {
        [$reportId, $replayed] = DB::transaction(function () use ($userId, $draftId, $location): array {
            $draft = $this->drafts->lockForAuthor($draftId, $userId) ?? throw new ModelNotFoundException;
            if ($draft->status === AiDraftStatus::Confirmed) {
                return [$draft->report_id ?? throw new RuntimeException('A confirmed draft has no report.'), true];
            }
            $this->transitions->next($draft->status, 'confirm');
            $typeId = $this->confirmableType($draft);
            $description = (string) $draft->extracted_description;
            if (mb_strlen($description) > self::MAX_DESCRIPTION) {
                throw ValidationException::withMessages(['extracted_description' => [
                    (string) trans('validation.max.string', ['attribute' => 'extracted_description', 'max' => self::MAX_DESCRIPTION]),
                ]]);
            }

            $report = $this->reports->handle(new AiBotReportData(
                citizenId: $userId,
                reportTypeId: $typeId,
                isAnonymous: $draft->is_anonymous,
                description: $description,
                severity: $draft->extracted_severity,
                location: $location,
                locationText: $draft->extracted_location_text,
            ));
            $this->drafts->markConfirmed($draft->id, $report->id);

            return [$report->id, false];
        });

        $draft = $this->drafts->findForAuthor($draftId, $userId) ?? throw new RuntimeException('The confirmed draft could not be read back.');

        return new ConfirmedAiDraftData($draft, $this->myReports->handle($userId, $reportId), $replayed);
    }

    private function confirmableType(AiDraft $draft): int
    {
        $typeId = $draft->extracted_type_id ?? throw new ReportTypeRequired;
        $type = $this->types->handle($typeId) ?? throw new ReportTypeRequired;
        if ($type->name === SeededReportType::Sos->value) {
            throw ValidationException::withMessages(['extracted_type_id' => [(string) trans('validation.ai_type_not_allowed')]]);
        }

        return $type->id;
    }
}
