<?php

namespace App\Modules\AiDrafts;

use App\Modules\AiDrafts\Gateways\AiServiceGateway;
use App\Modules\AiDrafts\Gateways\HttpAiServiceGateway;
use App\Support\Modules\ModuleServiceProvider;

final class AiDraftsServiceProvider extends ModuleServiceProvider
{
    public function register(): void
    {
        $this->app->bind(AiServiceGateway::class, HttpAiServiceGateway::class);
    }

    protected function modulePath(): string
    {
        return __DIR__;
    }
}
