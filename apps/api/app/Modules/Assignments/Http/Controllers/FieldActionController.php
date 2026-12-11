<?php

namespace App\Modules\Assignments\Http\Controllers;

use App\Modules\Assignments\Actions\GetFieldActionAttachmentFileAction;
use App\Modules\Assignments\Actions\ListFieldActionsAction;
use App\Modules\Assignments\Actions\SubmitFieldActionAction;
use App\Modules\Assignments\DTOs\FieldActionData;
use App\Modules\Assignments\Http\Requests\SubmitFieldActionRequest;
use App\Modules\Assignments\Http\Resources\FieldFieldActionResource;
use App\Support\Http\AttachmentDownload;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Field action reports of the caller's unit (FR-033). */
final class FieldActionController
{
    use ResolvesCallerId;

    public function store(SubmitFieldActionRequest $request, string $assignmentId, SubmitFieldActionAction $action): JsonResponse
    {
        $created = $action->handle(self::callerId($request), $assignmentId, $request->actionTaken(), $request->attachment());

        return (new FieldFieldActionResource($created))->response($request)->setStatusCode(201);
    }

    public function index(Request $request, string $assignmentId, ListFieldActionsAction $action): JsonResponse
    {
        return new JsonResponse([
            'data' => array_map(fn (FieldActionData $a) => (new FieldFieldActionResource($a))->resolve($request), $action->handle(self::callerId($request), $assignmentId)),
        ]);
    }

    public function attachment(Request $request, string $assignmentId, string $fieldActionId, GetFieldActionAttachmentFileAction $action): StreamedResponse
    {
        $file = $action->forField(self::callerId($request), $assignmentId, $fieldActionId);

        return AttachmentDownload::stream($file->path, $file->mimeType, $file->sizeBytes, $file->downloadName);
    }
}
