<?php

use App\Modules\Settings\Http\Controllers\SettingController;
use Illuminate\Support\Facades\Route;

// Settings module routes, loaded under /api/v1 with the api middleware group by SettingsServiceProvider.
// Middleware must match each operation's x-required-roles / x-required-permissions
// (tests/Feature/Security/RouteAuthorizationTest.php).

// Every authenticated role (FR-006, D-12).
Route::middleware(['auth:api', 'role:Citizen,Dispatcher,Field Unit Representative,System Administrator', 'throttle:authenticated'])
    ->group(function (): void {
        Route::get('/settings/public', [SettingController::class, 'public']);
    });

// System Administrator with settings.manage (FR-036).
Route::middleware(['auth:api', 'role:System Administrator', 'permission:settings.manage', 'throttle:authenticated'])
    ->prefix('admin')
    ->group(function (): void {
        Route::get('/settings', [SettingController::class, 'index']);
        Route::put('/settings/{key}', [SettingController::class, 'update'])->where('key', '[a-z0-9_]{1,100}');
    });
