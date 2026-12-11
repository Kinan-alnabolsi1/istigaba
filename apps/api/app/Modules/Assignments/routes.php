<?php

use App\Modules\Assignments\Http\Controllers\FieldActionController;
use App\Modules\Assignments\Http\Controllers\FieldAssignmentController;
use App\Modules\Assignments\Http\Controllers\FieldUnitController;
use App\Modules\Assignments\Http\Controllers\MyFieldUnitController;
use App\Modules\Assignments\Http\Controllers\ReportAssignmentController;
use App\Support\Http\AttachmentDownload;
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

// S7 dispatcher side (FR-026, FR-033): writes need report.assign, reads report.view.
Route::middleware(['auth:api', 'role:Dispatcher', 'throttle:authenticated'])
    ->prefix('operations/reports/{reportId}')
    ->group(function (): void {
        Route::post('/assignments', [ReportAssignmentController::class, 'assign'])->middleware('permission:report.assign');
        Route::post('/assignments/active/reassign', [ReportAssignmentController::class, 'reassign'])->middleware('permission:report.assign');
        Route::get('/assignments', [ReportAssignmentController::class, 'index'])->middleware('permission:report.view');
        Route::get('/assignments/active', [ReportAssignmentController::class, 'active'])->middleware('permission:report.view');
        Route::get('/field-actions', [ReportAssignmentController::class, 'fieldActions'])->middleware('permission:report.view');
    });

// S7-D1: the Bearer JWT and permission are checked before the 5-minute signature (as S3 A05).
Route::get('/operations/reports/{reportId}/field-actions/{fieldActionId}/attachment', [ReportAssignmentController::class, 'fieldActionAttachment'])
    ->middleware(['auth:api', 'role:Dispatcher', 'permission:report.view', 'throttle:authenticated', 'signed:relative'])
    ->name(AttachmentDownload::OPERATIONS_FIELD_ACTION_ROUTE);
Route::get('/field/assignments/{assignmentId}/attachments/{attachmentId}', [FieldAssignmentController::class, 'attachment'])
    ->middleware(['auth:api', 'role:Field Unit Representative', 'permission:assignment.view_own', 'throttle:authenticated', 'signed:relative'])
    ->name(AttachmentDownload::FIELD_REPORT_ROUTE);
Route::get('/field/assignments/{assignmentId}/actions/{fieldActionId}/attachment', [FieldActionController::class, 'attachment'])
    ->middleware(['auth:api', 'role:Field Unit Representative', 'permission:assignment.view_own', 'throttle:authenticated', 'signed:relative'])
    ->name(AttachmentDownload::FIELD_ACTION_ROUTE);

// S7 field unit module (FR-021, FR-031..FR-033): the caller's own unit only (ownership in the Actions).
Route::middleware(['auth:api', 'role:Field Unit Representative', 'throttle:authenticated'])
    ->prefix('field')
    ->group(function (): void {
        Route::get('/assignments', [FieldAssignmentController::class, 'index'])->middleware('permission:assignment.view_own');
        Route::get('/assignments/{assignmentId}', [FieldAssignmentController::class, 'show'])->middleware('permission:assignment.view_own');
        Route::post('/assignments/{assignmentId}/en-route', [FieldAssignmentController::class, 'enRoute'])->middleware('permission:mission.update');
        Route::post('/assignments/{assignmentId}/on-site', [FieldAssignmentController::class, 'onSite'])->middleware('permission:mission.update');
        Route::post('/assignments/{assignmentId}/complete', [FieldAssignmentController::class, 'complete'])->middleware('permission:mission.update');
        Route::post('/assignments/{assignmentId}/actions', [FieldActionController::class, 'store'])->middleware(['permission:mission.update', 'throttle:field-action']);
        Route::get('/assignments/{assignmentId}/actions', [FieldActionController::class, 'index'])->middleware('permission:assignment.view_own');
        Route::get('/unit', [MyFieldUnitController::class, 'show'])->middleware('permission:field_unit.update_own');
        // S7-D10: the location limiter (10/min/user, shared with PUT /me/location); 429 documented (O-1, 2026-12-11).
        Route::patch('/unit', [MyFieldUnitController::class, 'update'])->middleware(['permission:field_unit.update_own', 'throttle:location']);
    });
