<?php

namespace App\Modules\AiDrafts;

use App\Modules\AiDrafts\Actions\IsConfirmedAiDraftAction;
use App\Modules\AiDrafts\Gateways\AiServiceGateway;
use App\Modules\AiDrafts\Gateways\HttpAiServiceGateway;
use App\Modules\AiDrafts\Http\Controllers\AiDraftController;
use App\Support\Modules\ModuleServiceProvider;
use App\Support\RateLimiting\RateLimits;
use Illuminate\Http\Request;

final class AiDraftsServiceProvider extends ModuleServiceProvider
{
    public function register(): void
    {
        $this->app->bind(AiServiceGateway::class, HttpAiServiceGateway::class);
    }

    public function boot(): void
    {
        parent::boot();

        // Q7: replaying the confirm of an already confirmed draft doesn't consume the manual-report quota.
        RateLimits::exemptManualReport(static function (Request $request): bool {
            $user = $request->user()?->getAuthIdentifier();
            $draftId = $request->route('draftId');

            return $request->route()?->getName() === AiDraftController::CONFIRM_ROUTE
                && is_string($user) && is_string($draftId)
                && app(IsConfirmedAiDraftAction::class)->handle($user, $draftId);
        });
    }

    protected function modulePath(): string
    {
        return __DIR__;
    }
}
