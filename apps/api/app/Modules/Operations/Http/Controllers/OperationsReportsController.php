<?php

namespace App\Modules\Operations\Http\Controllers;

use App\Modules\Operations\Actions\GetOperationsMapReportsAction;
use App\Modules\Operations\Actions\GetOperationsReportAction;
use App\Modules\Operations\Actions\ListOperationsReportsAction;
use App\Modules\Operations\DTOs\MapReportPointData;
use App\Modules\Operations\DTOs\OperationsReportSummaryData;
use App\Modules\Operations\Http\Requests\GetOperationsMapReportsRequest;
use App\Modules\Operations\Http\Requests\ListOperationsReportsRequest;
use App\Modules\Operations\Http\Resources\OperationsMapReportPointResource;
use App\Modules\Operations\Http\Resources\OperationsReportResource;
use App\Modules\Operations\Http\Resources\OperationsReportSummaryResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class OperationsReportsController
{
    public function index(ListOperationsReportsRequest $request, ListOperationsReportsAction $action): JsonResponse
    {
        $filters = $request->filters();
        $page = $action->handle($filters);

        return response()->json([
            'data' => array_map(fn (OperationsReportSummaryData $r): array => (new OperationsReportSummaryResource($r))->toArray($request), $page['items']),
            'meta' => ['page' => $filters->page, 'per_page' => $filters->perPage, 'total' => $page['total']],
        ]);
    }

    public function map(GetOperationsMapReportsRequest $request, GetOperationsMapReportsAction $action): JsonResponse
    {
        return response()->json([
            'data' => array_map(fn (MapReportPointData $p): array => (new OperationsMapReportPointResource($p))->toArray($request), $action->handle($request->filters())),
        ]);
    }

    public function show(Request $request, string $reportId, GetOperationsReportAction $action): JsonResponse
    {
        return (new OperationsReportResource($action->handle($reportId)))->response($request);
    }
}
