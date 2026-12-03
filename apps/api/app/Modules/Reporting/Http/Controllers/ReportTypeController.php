<?php

namespace App\Modules\Reporting\Http\Controllers;

use App\Modules\Reporting\Actions\CreateReportTypeAction;
use App\Modules\Reporting\Actions\ListReportTypesAction;
use App\Modules\Reporting\Actions\UpdateReportTypeAction;
use App\Modules\Reporting\Http\Requests\CreateReportTypeRequest;
use App\Modules\Reporting\Http\Requests\ListReportTypesRequest;
use App\Modules\Reporting\Http\Requests\UpdateReportTypeRequest;
use App\Modules\Reporting\Http\Resources\PublicReportTypeResource;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Report Types tag: listReportTypes (FR-008, every role) and the admin writes (FR-036, `settings.manage`). */
final class ReportTypeController
{
    public function index(ListReportTypesRequest $request, ListReportTypesAction $action): JsonResponse
    {
        $types = $action->handle($request->purpose(), self::callerId($request));

        return new JsonResponse([
            'data' => array_map(fn ($type) => (new PublicReportTypeResource($type))->resolve($request), $types),
        ]);
    }

    public function store(CreateReportTypeRequest $request, CreateReportTypeAction $action): JsonResponse
    {
        $changes = $request->changes();
        $type = $action->handle(
            (string) ($changes['category'] ?? ''),
            (string) ($changes['name'] ?? ''),
            (string) ($changes['responsible_authority'] ?? ''),
            self::callerId($request),
            $request->ip(),
        );

        return (new PublicReportTypeResource($type))->response($request)->setStatusCode(201);
    }

    public function update(UpdateReportTypeRequest $request, int $reportTypeId, UpdateReportTypeAction $action): PublicReportTypeResource
    {
        return new PublicReportTypeResource($action->handle($reportTypeId, $request->changes(), self::callerId($request), $request->ip()));
    }

    private static function callerId(Request $request): string
    {
        $id = $request->user()?->getAuthIdentifier();

        return is_string($id) ? $id : throw new AuthenticationException;
    }
}
