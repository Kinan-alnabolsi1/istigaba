<?php

namespace App\Modules\Notifications\Http\Controllers;

use App\Modules\Notifications\Actions\CreateGeographicAlertAction;
use App\Modules\Notifications\Actions\GetGeographicAlertAction;
use App\Modules\Notifications\Actions\ListAreaAlertsAction;
use App\Modules\Notifications\DTOs\AreaAlertData;
use App\Modules\Notifications\Http\Requests\AlertPageRequest;
use App\Modules\Notifications\Http\Requests\CreateAlertRequest;
use App\Modules\Notifications\Http\Resources\MeAreaAlertResource;
use App\Modules\Notifications\Http\Resources\OperationsAlertResource;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class AlertsController
{
    public function store(CreateAlertRequest $request, CreateGeographicAlertAction $action): JsonResponse
    {
        $result = $action->handle($request->alertData(), self::actor($request));

        return response()->json(['alert' => (new OperationsAlertResource($result['alert']))->toArray($request), 'recipient_count' => $result['recipient_count']], 201);
    }

    public function show(Request $request, string $alertId, GetGeographicAlertAction $action): JsonResponse
    {
        return response()->json((new OperationsAlertResource($action->handle($alertId)))->toArray($request));
    }

    public function index(AlertPageRequest $request, ListAreaAlertsAction $action): JsonResponse
    {
        $operations = $request->routeIs('alerts.operations');
        $page = (int) $request->validated('page', 1);
        $size = (int) $request->validated('per_page', 25);
        $result = $action->handle($operations ? null : self::actor($request), $page, $size);

        return response()->json(['data' => array_map(static fn (AreaAlertData $row): array => ($operations ? new OperationsAlertResource($row) : new MeAreaAlertResource($row))->toArray($request), $result['items']),
            'meta' => ['page' => $page, 'per_page' => $size, 'total' => $result['total']]])->header('Cache-Control', 'private, no-store');
    }

    private static function actor(Request $request): string
    {
        $id = $request->user()?->getAuthIdentifier();
        if (! is_string($id)) {
            throw new AuthenticationException;
        }

        return $id;
    }
}
