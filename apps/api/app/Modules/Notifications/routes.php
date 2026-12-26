<?php

use App\Modules\Notifications\Http\Controllers\AlertsController;
use App\Modules\Notifications\Http\Controllers\MyNotificationsController;
use Illuminate\Support\Facades\Route;

// Notifications module routes, loaded under /api/v1 with the api middleware group by NotificationsServiceProvider.
// FR-011: every role reads its own notification centre (ownership inside the query). `read-all` is
// registered before the {notificationId} route.
Route::middleware(['auth:api', 'role:Citizen,Dispatcher,Field Unit Representative,System Administrator', 'throttle:authenticated'])
    ->prefix('me/notifications')
    ->group(function (): void {
        Route::get('/', [MyNotificationsController::class, 'index']);
        Route::post('/read-all', [MyNotificationsController::class, 'readAll']);
        Route::post('/{notificationId}/read', [MyNotificationsController::class, 'read']);
    });

Route::get('/me/area-alerts', [AlertsController::class, 'index'])->middleware(['auth:api', 'role:Citizen,Dispatcher,Field Unit Representative,System Administrator', 'throttle:authenticated']);
Route::middleware(['auth:api', 'role:Dispatcher', 'throttle:authenticated'])->prefix('operations/alerts')->group(function (): void {
    Route::post('/', [AlertsController::class, 'store'])->middleware('permission:alert.send');
    Route::get('/', [AlertsController::class, 'index'])->middleware('permission:alert.view')->name('alerts.operations');
    Route::get('/{alertId}', [AlertsController::class, 'show'])->middleware('permission:alert.view');
});
