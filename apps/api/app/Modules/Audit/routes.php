<?php

use App\Modules\Audit\Http\Controllers\AuditLogController;
use Illuminate\Support\Facades\Route;

// Audit module routes, loaded under /api/v1 with the api middleware group by AuditServiceProvider.
// Middleware must match each operation's x-required-roles / x-required-permissions
// (tests/Feature/Security/RouteAuthorizationTest.php). Read-only: audit rows are written only by
// RecordAuditEntryAction (H4).

// System Administrator with audit.view (FR-035).
Route::middleware(['auth:api', 'role:System Administrator', 'permission:audit.view', 'throttle:authenticated'])
    ->prefix('admin')
    ->group(function (): void {
        Route::get('/audit-logs', [AuditLogController::class, 'index']);
    });
