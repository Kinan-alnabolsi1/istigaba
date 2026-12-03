<?php

use App\Modules\Assignments\Http\Controllers\FieldUnitController;
use Illuminate\Support\Facades\Route;

// Assignments module routes, loaded under /api/v1 with the api middleware group by AssignmentsServiceProvider.
// Middleware must match each operation's x-required-roles / x-required-permissions
// (tests/Feature/Security/RouteAuthorizationTest.php).

// Dispatcher and System Administrator with field_unit.view (FR-021).
Route::middleware(['auth:api', 'role:Dispatcher,System Administrator', 'permission:field_unit.view', 'throttle:authenticated'])
    ->group(function (): void {
        Route::get('/field-units', [FieldUnitController::class, 'index']);
    });

// System Administrator with field_unit.manage (D-37). No delete route (users and assignments reference units).
Route::middleware(['auth:api', 'role:System Administrator', 'permission:field_unit.manage', 'throttle:authenticated'])
    ->prefix('admin')
    ->group(function (): void {
        Route::post('/field-units', [FieldUnitController::class, 'store']);
        Route::patch('/field-units/{fieldUnitId}', [FieldUnitController::class, 'update'])->whereNumber('fieldUnitId');
    });
