<?php

use App\Modules\Integration\Http\Controllers\SimulatedIntegrationLogController;
use Illuminate\Support\Facades\Route;

// Integration module routes, loaded under /api/v1 with the api middleware group by IntegrationServiceProvider.
// Middleware must match each operation's x-required-roles / x-required-permissions
// (tests/Feature/Security/RouteAuthorizationTest.php). FR-039: read-only; rows are written after assignments.
Route::middleware(['auth:api', 'role:System Administrator', 'permission:audit.view', 'throttle:authenticated'])
    ->prefix('admin')
    ->group(function (): void {
        Route::get('/simulated-integration-logs', [SimulatedIntegrationLogController::class, 'index']);
    });
