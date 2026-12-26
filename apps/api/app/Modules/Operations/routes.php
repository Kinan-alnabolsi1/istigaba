<?php

use App\Modules\Operations\Http\Controllers\OperationsReportAttachmentController;
use App\Modules\Operations\Http\Controllers\OperationsReportsController;
use App\Modules\Operations\Http\Controllers\ReportWorkflowController;
use App\Modules\Operations\Http\Controllers\StatisticsController;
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

// S6 workflow (FR-023, FR-024, FR-028): one route per transition, each with its own D-34 permission.
Route::middleware(['auth:api', 'role:Dispatcher', 'throttle:authenticated'])
    ->prefix('operations/reports')
    ->group(function (): void {
        Route::post('/{reportId}/review', [ReportWorkflowController::class, 'review'])->middleware('permission:report.review');
        Route::patch('/{reportId}', [ReportWorkflowController::class, 'update'])->middleware('permission:report.edit');
        Route::post('/{reportId}/close', [ReportWorkflowController::class, 'close'])->middleware('permission:report.close');
    });

Route::middleware(['auth:api', 'role:Dispatcher'])->prefix('operations')->group(function (): void {
    Route::get('statistics/overview', [StatisticsController::class, 'overview'])->middleware(['permission:statistics.view', 'throttle:authenticated'])->name('statistics.overview');
    Route::get('statistics/heatmap', [StatisticsController::class, 'heatmap'])->middleware(['permission:statistics.view', 'throttle:authenticated'])->name('statistics.heatmap');
    Route::get('exports', [StatisticsController::class, 'download'])->middleware(['permission:report.export', 'throttle:export'])->name('statistics.export');
});
