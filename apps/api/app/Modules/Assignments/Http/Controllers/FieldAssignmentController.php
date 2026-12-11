<?php

namespace App\Modules\Assignments\Http\Controllers;

use App\Modules\Assignments\Actions\GetFieldAssignmentAction;
use App\Modules\Assignments\Actions\GetFieldReportAttachmentFileAction;
use App\Modules\Assignments\Actions\ListFieldAssignmentsAction;
use App\Modules\Assignments\Actions\MarkEnRouteAction;
use App\Modules\Assignments\Actions\MarkMissionCompletedAction;
use App\Modules\Assignments\Actions\MarkOnSiteAction;
use App\Modules\Assignments\DTOs\FieldAssignmentData;
use App\Modules\Assignments\Http\Requests\ListFieldAssignmentsRequest;
use App\Modules\Assignments\Http\Resources\FieldAssignmentResource;
use App\Modules\Assignments\Http\Resources\FieldAssignmentSummaryResource;
use App\Modules\Assignments\Http\Resources\FieldMissionUpdateResource;
use App\Support\Http\AttachmentDownload;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Field unit module (FR-031, FR-032): the caller's unit only. */
final class FieldAssignmentController
{
    use ResolvesCallerId;

    public function index(ListFieldAssignmentsRequest $request, ListFieldAssignmentsAction $action): JsonResponse
    {
        $filters = $request->filters();
        $page = $action->handle(self::callerId($request), $filters);

        return new JsonResponse([
            'data' => array_map(fn (FieldAssignmentData $a) => (new FieldAssignmentSummaryResource($a))->resolve($request), $page['items']),
            'meta' => ['page' => $filters->page, 'per_page' => $filters->perPage, 'total' => $page['total']],
        ]);
    }

    public function show(Request $request, string $assignmentId, GetFieldAssignmentAction $action): JsonResponse
    {
        return (new FieldAssignmentResource($action->handle(self::callerId($request), $assignmentId)))->response($request);
    }

    public function enRoute(Request $request, string $assignmentId, MarkEnRouteAction $action): JsonResponse
    {
        return (new FieldMissionUpdateResource($action->handle(self::callerId($request), $assignmentId)))->response($request);
    }

    public function onSite(Request $request, string $assignmentId, MarkOnSiteAction $action): JsonResponse
    {
        return (new FieldMissionUpdateResource($action->handle(self::callerId($request), $assignmentId)))->response($request);
    }

    public function complete(Request $request, string $assignmentId, MarkMissionCompletedAction $action): JsonResponse
    {
        return (new FieldMissionUpdateResource($action->handle(self::callerId($request), $assignmentId)))->response($request);
    }

    public function attachment(Request $request, string $assignmentId, string $attachmentId, GetFieldReportAttachmentFileAction $action): StreamedResponse
    {
        $file = $action->handle(self::callerId($request), $assignmentId, $attachmentId);

        return AttachmentDownload::stream($file->path, $file->mimeType, $file->sizeBytes, $file->downloadName);
    }
}
