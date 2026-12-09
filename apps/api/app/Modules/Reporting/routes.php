<?php

use App\Modules\Reporting\Http\Controllers\ManualReportController;
use App\Modules\Reporting\Http\Controllers\MyReportAttachmentController;
use App\Modules\Reporting\Http\Controllers\MyReportsController;
use App\Modules\Reporting\Http\Controllers\ReportTypeController;
use App\Support\Http\AttachmentDownload;
use Illuminate\Support\Facades\Route;

// Reporting module routes, loaded under /api/v1 with the api middleware group by ReportingServiceProvider.
// Middleware must match each operation's x-required-roles / x-required-permissions
// (tests/Feature/Security/RouteAuthorizationTest.php).

Route::post('/me/reports', [ManualReportController::class, 'store'])
    ->middleware(['auth:api', 'role:Citizen', 'throttle:manual-report']);

// FR-010: own reports only (owner scope inside the query).
Route::middleware(['auth:api', 'role:Citizen', 'throttle:authenticated'])->group(function (): void {
    Route::get('/me/reports', [MyReportsController::class, 'index']);
    Route::get('/me/reports/{reportId}', [MyReportsController::class, 'show']);
});

// S3 A05: the Bearer JWT is checked before the 5-minute signature (signed:relative).
Route::get('/me/reports/{reportId}/attachments/{attachmentId}', [MyReportAttachmentController::class, 'show'])
    ->middleware(['auth:api', 'role:Citizen', 'throttle:authenticated', 'signed:relative'])
    ->name(AttachmentDownload::CITIZEN_ROUTE);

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
