<?php

namespace App\Modules\Integration\Http\Controllers;

use App\Modules\Integration\Actions\ListSimulatedIntegrationLogsAction;
use App\Modules\Integration\DTOs\SimulatedIntegrationLogData;
use App\Modules\Integration\Http\Requests\ListSimulatedIntegrationLogsRequest;
use App\Modules\Integration\Http\Resources\AdminSimulatedIntegrationLogResource;
use Illuminate\Http\JsonResponse;

/** `listSimulatedIntegrationLogs` (FR-039, `audit.view`), read-only. */
final class SimulatedIntegrationLogController
{
    public function index(ListSimulatedIntegrationLogsRequest $request, ListSimulatedIntegrationLogsAction $action): JsonResponse
    {
        $page = $request->integer('page', 1);
        $perPage = $request->integer('per_page', 25);
        $result = $action->handle($request->assignmentId(), $page, $perPage);

        return new JsonResponse([
            'data' => array_map(fn (SimulatedIntegrationLogData $log) => (new AdminSimulatedIntegrationLogResource($log))->resolve($request), $result['items']),
            'meta' => ['page' => $page, 'per_page' => $perPage, 'total' => $result['total']],
        ]);
    }
}
