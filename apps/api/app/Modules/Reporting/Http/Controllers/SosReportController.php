<?php

namespace App\Modules\Reporting\Http\Controllers;

use App\Modules\Reporting\Actions\CreateSosReportAction;
use App\Modules\Reporting\Http\Requests\CreateSosReportRequest;
use App\Modules\Reporting\Http\Resources\CitizenReportResource;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;

/** createSosReport (FR-006): 201 for a new report, 200 for an idempotent replay (D-10). */
final class SosReportController
{
    public function store(CreateSosReportRequest $request, CreateSosReportAction $action): JsonResponse
    {
        $callerId = $request->user()?->getAuthIdentifier();
        if (! is_string($callerId)) {
            throw new AuthenticationException;
        }

        $result = $action->handle($callerId, $request->idempotencyKey(), $request->location());

        return (new CitizenReportResource($result->report))->response($request)->setStatusCode($result->replayed ? 200 : 201);
    }
}
