<?php

namespace App\Modules\Identity\Http\Controllers;

use App\Modules\Identity\Actions\CitizenIdentityAction;
use App\Modules\Identity\Http\Requests\DecideIdentityRequest;
use App\Modules\Identity\Http\Requests\ReplaceIdentityRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

final class CitizenIdentityController
{
    use ResolvesCaller;

    public function show(Request $request, CitizenIdentityAction $action): JsonResponse
    {
        return response()->json($action->profile($this->callerId($request)))->header('Cache-Control', 'private, no-store');
    }

    public function documents(Request $request, string $userId, CitizenIdentityAction $action): JsonResponse
    {
        return response()->json($action->reviewFile($userId, $this->callerId($request)))->header('Cache-Control', 'private, no-store');
    }

    public function decide(DecideIdentityRequest $request, string $userId, CitizenIdentityAction $action): Response
    {
        $action->decide($userId, $this->callerId($request), $request->integer('revision'), (string) $request->string('decision'));

        return response()->noContent();
    }

    public function replace(ReplaceIdentityRequest $request, CitizenIdentityAction $action): Response
    {
        $action->replace($this->callerId($request), $request->integer('revision'), (string) $request->string('id_front'), (string) $request->string('id_back'));

        return response()->noContent();
    }
}
