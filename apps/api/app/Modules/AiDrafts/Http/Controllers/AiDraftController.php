<?php

namespace App\Modules\AiDrafts\Http\Controllers;

use App\Modules\AiDrafts\Actions\CancelAiDraftAction;
use App\Modules\AiDrafts\Actions\ConfirmAiDraftAction;
use App\Modules\AiDrafts\Actions\CreateAiDraftFromAudioAction;
use App\Modules\AiDrafts\Actions\CreateAiDraftFromTextAction;
use App\Modules\AiDrafts\Actions\GetAiDraftAction;
use App\Modules\AiDrafts\Actions\UpdateAiDraftAction;
use App\Modules\AiDrafts\Http\Requests\ConfirmAiDraftRequest;
use App\Modules\AiDrafts\Http\Requests\CreateAiAudioDraftRequest;
use App\Modules\AiDrafts\Http\Requests\CreateAiTextDraftRequest;
use App\Modules\AiDrafts\Http\Requests\UpdateAiDraftRequest;
use App\Modules\AiDrafts\Http\Resources\CitizenAiDraftResource;
use App\Modules\AiDrafts\Http\Resources\CitizenConfirmedAiDraftResource;
use App\Support\Time\Deadline;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** /me/ai-drafts (FR-013, FR-014, FR-016). Server deadlines from config (Q10): text 15 s, audio 60 s. */
final class AiDraftController
{
    public const CONFIRM_ROUTE = 'ai-drafts.confirm';

    public function storeText(CreateAiTextDraftRequest $request, CreateAiDraftFromTextAction $action): JsonResponse
    {
        $deadline = Deadline::forRequest($request, (int) config('ai.deadline_seconds.text'));
        $draft = $action->handle(self::caller($request), $request->inputText(), $request->isAnonymous(), $deadline);

        return (new CitizenAiDraftResource($draft))->response($request)->setStatusCode(201);
    }

    public function storeAudio(CreateAiAudioDraftRequest $request, CreateAiDraftFromAudioAction $action): JsonResponse
    {
        $deadline = Deadline::forRequest($request, (int) config('ai.deadline_seconds.audio'));
        $draft = $action->handle(self::caller($request), $request->audio(), $request->isAnonymous(), $deadline);

        return (new CitizenAiDraftResource($draft))->response($request)->setStatusCode(201);
    }

    public function show(Request $request, string $draftId, GetAiDraftAction $action): JsonResponse
    {
        return (new CitizenAiDraftResource($action->handle(self::caller($request), $draftId)))->response($request);
    }

    public function update(UpdateAiDraftRequest $request, string $draftId, UpdateAiDraftAction $action): JsonResponse
    {
        return (new CitizenAiDraftResource($action->handle(self::caller($request), $draftId, $request->edits())))->response($request);
    }

    public function cancel(Request $request, string $draftId, CancelAiDraftAction $action): JsonResponse
    {
        return (new CitizenAiDraftResource($action->handle(self::caller($request), $draftId)))->response($request);
    }

    public function confirm(ConfirmAiDraftRequest $request, string $draftId, ConfirmAiDraftAction $action): JsonResponse
    {
        $result = $action->handle(self::caller($request), $draftId, $request->location());

        return (new CitizenConfirmedAiDraftResource($result))->response($request)->setStatusCode($result->replayed ? 200 : 201);
    }

    private static function caller(Request $request): string
    {
        $id = $request->user()?->getAuthIdentifier();
        if (! is_string($id)) {
            throw new AuthenticationException;
        }

        return $id;
    }
}
