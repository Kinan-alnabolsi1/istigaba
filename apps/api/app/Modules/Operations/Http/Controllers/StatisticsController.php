<?php

namespace App\Modules\Operations\Http\Controllers;

use App\Modules\Operations\Actions\ExportReportsAction;
use App\Modules\Operations\Actions\GetStatisticsHeatmapAction;
use App\Modules\Operations\Actions\GetStatisticsOverviewAction;
use App\Modules\Operations\Http\Requests\StatisticsRequest;
use App\Modules\Operations\Http\Resources\OperationsStatisticsResource;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

final class StatisticsController
{
    public function overview(StatisticsRequest $request, GetStatisticsOverviewAction $action): JsonResponse
    {
        return $this->aggregate($request, $action->handle($request->filters()));
    }

    public function heatmap(StatisticsRequest $request, GetStatisticsHeatmapAction $action): JsonResponse
    {
        return $this->aggregate($request, $action->handle($request->filters(), (int) $request->validated('cell_size_m', 500)));
    }

    /** @param array<string,mixed> $data */
    private function aggregate(StatisticsRequest $request, array $data): JsonResponse
    {
        return response()->json((new OperationsStatisticsResource($data))->toArray($request))->header('Cache-Control', 'private, no-store');
    }

    public function download(StatisticsRequest $request, ExportReportsAction $action): Response
    {
        $actor = $request->user()?->getAuthIdentifier();
        if (! is_string($actor)) {
            throw new AuthenticationException;
        }
        $format = $request->validated('format');
        $dataset = $request->validated('dataset');
        $file = $action->handle($request->filters(), $dataset, $format, $actor);

        return response($file, 200, [
            'Content-Type' => $format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => 'attachment; filename="istigaba-'.$dataset.'.'.$format.'"',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
