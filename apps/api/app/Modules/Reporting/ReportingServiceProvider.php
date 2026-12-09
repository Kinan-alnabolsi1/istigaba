<?php

namespace App\Modules\Reporting;

use App\Modules\Reporting\Http\Middleware\RecordFailedRevealAttempt;
use App\Support\Http\NoStore;
use App\Support\Modules\ModuleServiceProvider;
use Illuminate\Routing\Router;

final class ReportingServiceProvider extends ModuleServiceProvider
{
    protected function modulePath(): string
    {
        return __DIR__;
    }

    public function boot(): void
    {
        // FR-037: identity reveal route middleware (docs/plans/S4.md §1.1).
        $router = $this->app->make(Router::class);
        $router->aliasMiddleware('no-store', NoStore::class);
        $router->aliasMiddleware('reveal-attempt', RecordFailedRevealAttempt::class);

        parent::boot();
    }
}
