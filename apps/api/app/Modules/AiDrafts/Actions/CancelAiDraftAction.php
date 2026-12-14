<?php

namespace App\Modules\AiDrafts\Actions;

use App\Modules\AiDrafts\DTOs\AiDraftData;
use App\Modules\AiDrafts\Enums\AiDraftStatus;
use App\Modules\AiDrafts\Queries\AiDraftQuery;
use App\Modules\AiDrafts\Services\AiDraftTransitions;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * cancelAiDraft (FR-016). The first cancel sets `cancelled` and moves `expires_at` to database now + 168 h
 * (R-WRITE); a repeated cancel is an idempotent 200 that changes nothing; a confirmed draft is 409.
 */
final readonly class CancelAiDraftAction
{
    public function __construct(
        private AiDraftQuery $drafts,
        private AiDraftTransitions $transitions,
    ) {}

    public function handle(string $userId, string $draftId): AiDraftData
    {
        DB::transaction(function () use ($userId, $draftId): void {
            $draft = $this->drafts->lockForAuthor($draftId, $userId) ?? throw new ModelNotFoundException;
            $next = $this->transitions->next($draft->status, 'cancel');
            if ($draft->status !== AiDraftStatus::Cancelled) {
                $this->drafts->applyCitizenWrite($draft->id, ['status' => $next->value]);
            }
        });

        return $this->drafts->findForAuthor($draftId, $userId)
            ?? throw new RuntimeException('The cancelled AI draft could not be read back.');
    }
}
