<?php

namespace App\Modules\Audit\Http\Controllers;

use App\Modules\Audit\Actions\ListAuditLogsAction;
use App\Modules\Audit\DTOs\AuditLogData;
use App\Modules\Audit\Http\Requests\ListAuditLogsRequest;
use App\Modules\Audit\Http\Resources\AdminAuditLogResource;
use Illuminate\Http\JsonResponse;

/** Audit Logs tag: listAuditLogs (FR-035), read-only. There is no write route for audit rows. */
final class AuditLogController
{
    public function index(ListAuditLogsRequest $request, ListAuditLogsAction $action): JsonResponse
    {
        $page = $action->handle($request->filter());

        return new JsonResponse([
            'data' => array_map(fn (AuditLogData $log) => (new AdminAuditLogResource($log))->resolve($request), $page->items()),
            'meta' => ['page' => $page->currentPage(), 'per_page' => $page->perPage(), 'total' => $page->total()],
        ]);
    }
}
