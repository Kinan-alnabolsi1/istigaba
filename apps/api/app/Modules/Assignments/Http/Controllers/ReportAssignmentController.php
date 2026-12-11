<?php

namespace App\Modules\Assignments\Http\Controllers;

use App\Modules\Assignments\Actions\AssignReportAction;
use App\Modules\Assignments\Actions\GetActiveAssignmentAction;
use App\Modules\Assignments\Actions\GetFieldActionAttachmentFileAction;
use App\Modules\Assignments\Actions\ListReportAssignmentsAction;
use App\Modules\Assignments\Actions\ListReportFieldActionsAction;
use App\Modules\Assignments\Actions\ReassignReportAction;
use App\Modules\Assignments\DTOs\AssignmentData;
use App\Modules\Assignments\DTOs\FieldActionData;
use App\Modules\Assignments\Http\Requests\AssignReportRequest;
use App\Modules\Assignments\Http\Requests\ReassignReportRequest;
use App\Modules\Assignments\Http\Resources\OperationsAssignmentResource;
use App\Modules\Assignments\Http\Resources\OperationsAssignmentResultResource;
use App\Modules\Assignments\Http\Resources\OperationsFieldActionResource;
use App\Support\Http\AttachmentDownload;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Dispatcher side of assignments (FR-026) and field action reads (FR-033). */
final class ReportAssignmentController
{
    use ResolvesCallerId;

    public function assign(AssignReportRequest $request, string $reportId, AssignReportAction $action): JsonResponse
    {
        $result = $action->handle($reportId, $request->fieldUnitId(), self::callerId($request), $request->ip());

        return (new OperationsAssignmentResultResource($result))->response($request)->setStatusCode(201);
    }

    public function reassign(ReassignReportRequest $request, string $reportId, ReassignReportAction $action): JsonResponse
    {
        $result = $action->handle($reportId, $request->fieldUnitId(), $request->note(), self::callerId($request), $request->ip());

        return (new OperationsAssignmentResultResource($result))->response($request)->setStatusCode(201);
    }

    public function index(Request $request, string $reportId, ListReportAssignmentsAction $action): JsonResponse
    {
        return new JsonResponse([
            'data' => array_map(fn (AssignmentData $a) => (new OperationsAssignmentResource($a))->resolve($request), $action->handle($reportId)),
        ]);
    }

    public function active(Request $request, string $reportId, GetActiveAssignmentAction $action): JsonResponse
    {
        return (new OperationsAssignmentResource($action->handle($reportId)))->response($request);
    }

    public function fieldActions(Request $request, string $reportId, ListReportFieldActionsAction $action): JsonResponse
    {
        return new JsonResponse([
            'data' => array_map(fn (FieldActionData $a) => (new OperationsFieldActionResource($a))->resolve($request), $action->handle($reportId)),
        ]);
    }

    public function fieldActionAttachment(string $reportId, string $fieldActionId, GetFieldActionAttachmentFileAction $action): StreamedResponse
    {
        $file = $action->forOperations($reportId, $fieldActionId);

        return AttachmentDownload::stream($file->path, $file->mimeType, $file->sizeBytes, $file->downloadName);
    }
}
