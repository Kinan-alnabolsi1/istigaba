<?php

namespace App\Modules\Reporting\Http\Controllers;

use App\Modules\Reporting\Actions\GetMyReportAction;
use App\Modules\Reporting\Actions\ListMyReportsAction;
use App\Modules\Reporting\DTOs\CitizenReportSummaryData;
use App\Modules\Reporting\Http\Requests\ListMyReportsRequest;
use App\Modules\Reporting\Http\Resources\CitizenReportResource;
use App\Modules\Reporting\Http\Resources\CitizenReportSummaryResource;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class MyReportsController
{
    public function index(ListMyReportsRequest $request, ListMyReportsAction $action): JsonResponse
    {
        $filters = $request->filters();
        $page = $action->handle(self::caller($request), $filters);

        return response()->json([
            'data' => array_map(
                fn (CitizenReportSummaryData $r): array => (new CitizenReportSummaryResource($r))->toArray($request),
                $page['items'],
            ),
            'meta' => ['page' => $filters->page, 'per_page' => $filters->perPage, 'total' => $page['total']],
        ]);
    }

    public function show(Request $request, string $reportId, GetMyReportAction $action): JsonResponse
    {
        return (new CitizenReportResource($action->handle(self::caller($request), $reportId)))->response($request);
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
