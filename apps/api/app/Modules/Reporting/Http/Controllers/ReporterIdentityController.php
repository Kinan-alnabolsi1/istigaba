<?php

namespace App\Modules\Reporting\Http\Controllers;

use App\Modules\Reporting\Actions\RevealReporterIdentityAction;
use App\Modules\Reporting\Http\Requests\RevealReporterIdentityRequest;
use App\Modules\Reporting\Http\Resources\AdminRevealedIdentityResource;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;

/** revealAnonymousReporterIdentity (FR-037). The caller's real request IP goes into the audit row (S4 Q2). */
final class ReporterIdentityController
{
    public function reveal(RevealReporterIdentityRequest $request, string $reportId, RevealReporterIdentityAction $action): JsonResponse
    {
        $actorId = $request->user()?->getAuthIdentifier();
        if (! is_string($actorId)) {
            throw new AuthenticationException;
        }

        return (new AdminRevealedIdentityResource($action->handle($reportId, $request->reason(), $actorId, $request->ip())))
            ->response($request);
    }
}
