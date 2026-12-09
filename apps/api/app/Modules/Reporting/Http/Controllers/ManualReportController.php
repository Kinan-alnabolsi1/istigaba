<?php

namespace App\Modules\Reporting\Http\Controllers;

use App\Modules\Reporting\Actions\CreateManualReportAction;
use App\Modules\Reporting\Http\Requests\CreateManualReportRequest;
use App\Modules\Reporting\Http\Resources\CitizenReportResource;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;

final class ManualReportController
{
    public function store(CreateManualReportRequest $request, CreateManualReportAction $action): JsonResponse
    {
        $callerId = $request->user()?->getAuthIdentifier();
        if (! is_string($callerId)) {
            throw new AuthenticationException;
        }

        return (new CitizenReportResource($action->handle($callerId, $request->reportData())))->response($request)->setStatusCode(201);
    }
}
