<?php

namespace App\Modules\Reporting\Http\Controllers;

use App\Modules\Reporting\Actions\GetReportAttachmentFileAction;
use App\Support\Http\AttachmentDownload;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class MyReportAttachmentController
{
    public function show(Request $request, string $reportId, string $attachmentId, GetReportAttachmentFileAction $action): StreamedResponse
    {
        $callerId = $request->user()?->getAuthIdentifier();
        if (! is_string($callerId)) {
            throw new AuthenticationException;
        }

        $file = $action->handle($reportId, $attachmentId, $callerId);

        return AttachmentDownload::stream($file->path, $file->mimeType, $file->sizeBytes, $file->downloadName);
    }
}
