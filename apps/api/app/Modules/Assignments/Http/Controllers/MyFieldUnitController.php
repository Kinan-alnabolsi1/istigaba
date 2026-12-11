<?php

namespace App\Modules\Assignments\Http\Controllers;

use App\Modules\Assignments\Actions\GetMyFieldUnitAction;
use App\Modules\Assignments\Actions\UpdateMyFieldUnitAction;
use App\Modules\Assignments\Http\Requests\UpdateMyFieldUnitRequest;
use App\Modules\Assignments\Http\Resources\FieldMyUnitResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The representative's own unit (FR-021, S7-G1, S7-D10). */
final class MyFieldUnitController
{
    use ResolvesCallerId;

    public function show(Request $request, GetMyFieldUnitAction $action): JsonResponse
    {
        return (new FieldMyUnitResource($action->handle(self::callerId($request))))->response($request);
    }

    public function update(UpdateMyFieldUnitRequest $request, UpdateMyFieldUnitAction $action): JsonResponse
    {
        $unit = $action->handle(self::callerId($request), $request->availability(), $request->location());

        return (new FieldMyUnitResource($unit))->response($request);
    }
}
