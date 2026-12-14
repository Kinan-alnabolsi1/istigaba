<?php

namespace App\Modules\AiDrafts\Services;

use App\Modules\AiDrafts\Enums\AiDraftStatus;
use App\Support\Exceptions\InvalidStateTransition;
use InvalidArgumentException;

/**
 * The single transition table for AI drafts (S8 §3.2). Any move not listed is 409
 * `invalid_state_transition`. A repeated cancel on a cancelled draft is an idempotent no-op (cancelAiDraft).
 */
final class AiDraftTransitions
{
    /** @var array<string, array<string, AiDraftStatus>> action => from => to */
    private const TABLE = [
        'update' => [
            'pending_review' => AiDraftStatus::Edited,
            'edited' => AiDraftStatus::Edited,
        ],
        'cancel' => [
            'pending_review' => AiDraftStatus::Cancelled,
            'edited' => AiDraftStatus::Cancelled,
            'cancelled' => AiDraftStatus::Cancelled,
        ],
        'confirm' => [
            'pending_review' => AiDraftStatus::Confirmed,
            'edited' => AiDraftStatus::Confirmed,
        ],
    ];

    public function next(AiDraftStatus $from, string $action): AiDraftStatus
    {
        if (! array_key_exists($action, self::TABLE)) {
            throw new InvalidArgumentException("Unknown AI draft action {$action}.");
        }

        return self::TABLE[$action][$from->value] ?? throw new InvalidStateTransition;
    }
}
