<?php

use App\Modules\Operations\Http\Controllers\OperationsReportAttachmentController;
use App\Modules\Operations\Http\Controllers\OperationsReportsController;
use App\Support\Http\AttachmentDownload;
use Illuminate\Support\Facades\Route;

// Operations module routes, loaded under /api/v1 with the api middleware group by OperationsServiceProvider.
// Group by audience scope: /me, /operations, /field, /admin (CLAUDE.md §3.5). Middleware must match each
// operation's x-required-roles / x-required-permissions (tests/Feature/Security/RouteAuthorizationTest.php).

// S3 A05: the Bearer JWT and permission are checked before the 5-minute signature.
Route::get('/operations/reports/{reportId}/attachments/{attachmentId}', [OperationsReportAttachmentController::class, 'show'])
    ->middleware(['auth:api', 'role:Dispatcher', 'permission:report.view', 'throttle:authenticated', 'signed:relative'])
    ->name(AttachmentDownload::OPERATIONS_ROUTE);

// FR-019, FR-020, FR-022, FR-023: dispatcher reads. `map` is registered before the UUID route.
Route::middleware(['auth:api', 'role:Dispatcher', 'permission:report.view', 'throttle:authenticated'])
    ->prefix('operations/reports')
    ->group(function (): void {
        Route::get('/', [OperationsReportsController::class, 'index']);
        Route::get('/map', [OperationsReportsController::class, 'map']);
        Route::get('/{reportId}', [OperationsReportsController::class, 'show']);
    });
