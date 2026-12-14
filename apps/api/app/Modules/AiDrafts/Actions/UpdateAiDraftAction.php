<?php

namespace App\Modules\AiDrafts\Actions;

use App\Modules\AiDrafts\DTOs\AiDraftData;
use App\Modules\AiDrafts\Queries\AiDraftQuery;
use App\Modules\AiDrafts\Services\AiDraftTransitions;
use App\Modules\Reporting\Actions\FindReportTypeAction;
use App\Modules\Reporting\Enums\SeededReportType;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use RuntimeException;

/**
 * updateAiDraft (FR-016, FR-009): row lock, 404 for missing/foreign/expired, 409 for confirmed or cancelled
 * (AiDraftTransitions), the SOS type refused (D-25). A successful edit sets `edited` and moves `expires_at`
 * to database now + 168 h (R-WRITE); a failed one changes nothing.
 */
final readonly class UpdateAiDraftAction
{
    public function __construct(
        private AiDraftQuery $drafts,
        private AiDraftTransitions $transitions,
        private FindReportTypeAction $types,
    ) {}

    /** @param  array<string, mixed>  $edits */
    public function handle(string $userId, string $draftId, array $edits): AiDraftData
    {
        DB::transaction(function () use ($userId, $draftId, $edits): void {
            $draft = $this->drafts->lockForAuthor($draftId, $userId) ?? throw new ModelNotFoundException;
            $next = $this->transitions->next($draft->status, 'update');
            if (array_key_exists('extracted_type_id', $edits)) {
                $this->assertSelectableType((int) $edits['extracted_type_id']);
            }
            $this->drafts->applyCitizenWrite($draft->id, $edits + ['status' => $next->value]);
        });

        return $this->drafts->findForAuthor($draftId, $userId)
            ?? throw new RuntimeException('The edited AI draft could not be read back.');
    }

    private function assertSelectableType(int $typeId): void
    {
        $type = $this->types->handle($typeId);
        if ($type === null) {
            throw ValidationException::withMessages(['extracted_type_id' => [(string) trans('validation.exists', ['attribute' => 'extracted_type_id'])]]);
        }
        if ($type->name === SeededReportType::Sos->value) {
            throw ValidationException::withMessages(['extracted_type_id' => [(string) trans('validation.ai_type_not_allowed')]]);
        }
    }
}
