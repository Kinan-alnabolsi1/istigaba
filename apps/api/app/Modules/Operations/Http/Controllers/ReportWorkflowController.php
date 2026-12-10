<?php

namespace App\Modules\Operations\Http\Controllers;

use App\Modules\Operations\Actions\CloseReportAction;
use App\Modules\Operations\Actions\StartReportReviewAction;
use App\Modules\Operations\Actions\UpdateOperationsReportAction;
use App\Modules\Operations\Http\Requests\CloseReportRequest;
use App\Modules\Operations\Http\Requests\UpdateOperationsReportRequest;
use App\Modules\Operations\Http\Resources\OperationsReportResource;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Dispatcher workflow writes (FR-023, FR-024, FR-028). */
final class ReportWorkflowController
{
    public function review(Request $request, string $reportId, StartReportReviewAction $action): JsonResponse
    {
        return (new OperationsReportResource($action->handle($reportId, self::caller($request))))->response($request);
    }

    public function update(UpdateOperationsReportRequest $request, string $reportId, UpdateOperationsReportAction $action): JsonResponse
    {
        $report = $action->handle($reportId, $request->changes(), self::caller($request), $request->ip());

        return (new OperationsReportResource($report))->response($request);
    }

    public function close(CloseReportRequest $request, string $reportId, CloseReportAction $action): JsonResponse
    {
        $report = $action->handle($reportId, $request->reason(), self::caller($request), $request->ip());

        return (new OperationsReportResource($report))->response($request);
    }

    private static function caller(Request $request): string
    {
        $id = $request->user()?->getAuthIdentifier();
        if (! is_string($id)) {
            throw new AuthenticationException;
        }

        return $id;
    }
}
