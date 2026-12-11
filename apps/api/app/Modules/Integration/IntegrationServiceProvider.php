<?php

namespace App\Modules\Integration;

use App\Modules\Integration\Gateways\AuthorityGateway;
use App\Modules\Integration\Gateways\SimulatedAuthorityGateway;
use App\Support\Modules\ModuleServiceProvider;

final class IntegrationServiceProvider extends ModuleServiceProvider
{
    protected function modulePath(): string
    {
        return __DIR__;
    }

    public function register(): void
    {
        // FR-039: the simulation layer stands in for the authorities; a real integration replaces this binding (FUT-005).
        $this->app->bind(AuthorityGateway::class, SimulatedAuthorityGateway::class);
    }
}
