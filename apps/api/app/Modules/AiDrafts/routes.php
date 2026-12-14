<?php

use App\Modules\AiDrafts\Http\Controllers\AiDraftController;
use App\Modules\AiDrafts\Http\Middleware\LimitAiDraftBody;
use Illuminate\Support\Facades\Route;

// AiDrafts module routes, loaded under /api/v1 with the api middleware group by AiDraftsServiceProvider.
// Middleware must match each operation's x-required-roles (tests/Feature/Security/RouteAuthorizationTest.php).
// `throttle:authenticated` is the general limit; the 10/hour AI draft quota is counted in the create actions,
// only for requests whose AI call ran or may have run (S8 §3.7, A-6).

Route::middleware(['auth:api', 'role:Citizen', 'throttle:authenticated', LimitAiDraftBody::class])
    ->prefix('me/ai-drafts')
    ->group(function (): void {
        Route::post('/text', [AiDraftController::class, 'storeText']);
        Route::post('/audio', [AiDraftController::class, 'storeAudio']);
        Route::get('/{draftId}', [AiDraftController::class, 'show']);
        Route::patch('/{draftId}', [AiDraftController::class, 'update']);
        Route::post('/{draftId}/cancel', [AiDraftController::class, 'cancel']);
    });

// Q7: confirm shares the manual-report quota (10/h, 30/d); a replay of an already confirmed draft isn't counted
// (exemption registered by AiDraftsServiceProvider).
Route::post('/me/ai-drafts/{draftId}/confirm', [AiDraftController::class, 'confirm'])
    ->middleware(['auth:api', 'role:Citizen', 'throttle:manual-report', LimitAiDraftBody::class])
    ->name(AiDraftController::CONFIRM_ROUTE);
