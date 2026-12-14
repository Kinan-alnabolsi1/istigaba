<?php

namespace App\Modules\AiDrafts\Actions;

use App\Modules\AiDrafts\DTOs\AiDraftData;
use App\Modules\AiDrafts\Queries\AiDraftQuery;
use Illuminate\Database\Eloquent\ModelNotFoundException;

/** getAiDraft (FR-016). Missing, foreign, expired or purged → 404 (G8, R-READ). Reading never moves the expiry. */
final readonly class GetAiDraftAction
{
    public function __construct(private AiDraftQuery $drafts) {}

    public function handle(string $userId, string $draftId): AiDraftData
    {
        return $this->drafts->findForAuthor($draftId, $userId) ?? throw new ModelNotFoundException;
    }
}
