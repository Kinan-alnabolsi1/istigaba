<?php

use App\Modules\Reporting\Http\Controllers\ManualReportController;
use App\Modules\Reporting\Http\Controllers\ReportTypeController;
use Illuminate\Support\Facades\Route;

// Reporting module routes, loaded under /api/v1 with the api middleware group by ReportingServiceProvider.
// Middleware must match each operation's x-required-roles / x-required-permissions
// (tests/Feature/Security/RouteAuthorizationTest.php).

Route::post('/me/reports', [ManualReportController::class, 'store'])
    ->middleware(['auth:api', 'role:Citizen', 'throttle:manual-report']);

// Every authenticated role (FR-008). `purpose=all` is limited to Dispatcher/Admin inside the action.
Route::middleware(['auth:api', 'role:Citizen,Dispatcher,Field Unit Representative,System Administrator', 'throttle:authenticated'])
    ->group(function (): void {
        Route::get('/report-types', [ReportTypeController::class, 'index']);
    });

// System Administrator with settings.manage (FR-036).
Route::middleware(['auth:api', 'role:System Administrator', 'permission:settings.manage', 'throttle:authenticated'])
    ->prefix('admin')
    ->group(function (): void {
        Route::post('/report-types', [ReportTypeController::class, 'store']);
        Route::patch('/report-types/{reportTypeId}', [ReportTypeController::class, 'update'])->whereNumber('reportTypeId');
    });
