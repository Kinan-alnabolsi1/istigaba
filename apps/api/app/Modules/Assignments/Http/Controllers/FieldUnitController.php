<?php

namespace App\Modules\Assignments\Http\Controllers;

use App\Modules\Assignments\Actions\CreateFieldUnitAction;
use App\Modules\Assignments\Actions\ListFieldUnitsAction;
use App\Modules\Assignments\Actions\UpdateFieldUnitAction;
use App\Modules\Assignments\DTOs\FieldUnitData;
use App\Modules\Assignments\Http\Requests\CreateFieldUnitRequest;
use App\Modules\Assignments\Http\Requests\ListFieldUnitsRequest;
use App\Modules\Assignments\Http\Requests\UpdateFieldUnitRequest;
use App\Modules\Assignments\Http\Resources\OperationsFieldUnitResource;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** listFieldUnits (FR-021, `field_unit.view`) and the admin writes (D-37, `field_unit.manage`). */
final class FieldUnitController
{
    public function index(ListFieldUnitsRequest $request, ListFieldUnitsAction $action): JsonResponse
    {
        $units = $action->handle($request->availability(), $request->unitType());

        return new JsonResponse([
            'data' => array_map(fn (FieldUnitData $u) => (new OperationsFieldUnitResource($u))->resolve($request), $units),
        ]);
    }

    public function store(CreateFieldUnitRequest $request, CreateFieldUnitAction $action): JsonResponse
    {
        $changes = $request->changes();
        $unit = $action->handle(
            (string) ($changes['name'] ?? ''),
            (string) ($changes['unit_type'] ?? ''),
            $changes['availability'] ?? null,
            $request->location(),
            self::callerId($request),
            $request->ip(),
        );

        return (new OperationsFieldUnitResource($unit))->response($request)->setStatusCode(201);
    }

    public function update(UpdateFieldUnitRequest $request, int $fieldUnitId, UpdateFieldUnitAction $action): OperationsFieldUnitResource
    {
        return new OperationsFieldUnitResource($action->handle(
            $fieldUnitId,
            $request->changes(),
            $request->location(),
            self::callerId($request),
            $request->ip(),
        ));
    }

    private static function callerId(Request $request): string
    {
        $id = $request->user()?->getAuthIdentifier();

        return is_string($id) ? $id : throw new AuthenticationException;
    }
}
