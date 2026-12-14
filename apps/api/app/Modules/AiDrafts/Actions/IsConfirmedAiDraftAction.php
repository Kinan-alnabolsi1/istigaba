<?php

namespace App\Modules\AiDrafts\Actions;

use App\Modules\AiDrafts\Queries\AiDraftQuery;

/** True when the draft is the caller's and already confirmed: its confirm replay doesn't count (Q7). */
final readonly class IsConfirmedAiDraftAction
{
    public function __construct(private AiDraftQuery $drafts) {}

    public function handle(string $userId, string $draftId): bool
    {
        return $this->drafts->isConfirmedForAuthor($draftId, $userId);
    }
}
