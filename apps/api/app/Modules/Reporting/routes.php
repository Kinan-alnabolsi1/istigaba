<?php

use App\Modules\Reporting\Http\Controllers\CitizenProfileController;
use App\Modules\Reporting\Http\Controllers\ManualReportController;
use App\Modules\Reporting\Http\Controllers\MyReportAttachmentController;
use App\Modules\Reporting\Http\Controllers\MyReportsController;
use App\Modules\Reporting\Http\Controllers\ReporterIdentityController;
use App\Modules\Reporting\Http\Controllers\ReportTypeController;
use App\Modules\Reporting\Http\Controllers\SosReportController;
use App\Support\Http\AttachmentDownload;
use App\Support\RateLimiting\ConsumeReportQuota;
use Illuminate\Support\Facades\Route;

// Reporting module routes, loaded under /api/v1 with the api middleware group by ReportingServiceProvider.
// Middleware must match each operation's x-required-roles / x-required-permissions
// (tests/Feature/Security/RouteAuthorizationTest.php).

Route::post('/me/reports', [ManualReportController::class, 'store'])
    ->middleware(['auth:api', 'role:Citizen', 'throttle:authenticated', ConsumeReportQuota::class]);

// FR-006: SOS after the client-side countdown (D-09). `throttle:sos` does not count replays (D-10).
Route::post('/me/reports/sos', [SosReportController::class, 'store'])
    ->middleware(['auth:api', 'role:Citizen', 'throttle:sos', ConsumeReportQuota::class]);

Route::get('/operations/reports/{reportId}/citizen', [CitizenProfileController::class, 'show'])
    ->whereUuid('reportId')->middleware(['auth:api', 'role:Dispatcher', 'permission:report.view', 'throttle:authenticated']);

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

// FR-037: the only route that returns an anonymous reporter's identity. `no-store` first so even 401 is
// covered; `reveal-attempt` records failed attempts of authenticated callers (D-29). reportId is checked
// in the action (404), not by a route constraint, so malformed ids are recorded too.
Route::post('/admin/reports/{reportId}/reporter-identity/reveal', [ReporterIdentityController::class, 'reveal'])
    ->middleware(['no-store', 'auth:api', 'reveal-attempt', 'role:System Administrator', 'permission:identity.reveal', 'throttle:identity-reveal']);
