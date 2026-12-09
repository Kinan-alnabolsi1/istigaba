<?php

namespace App\Modules\Operations\Http\Controllers;

use App\Modules\Reporting\Actions\GetReportAttachmentFileAction;
use App\Support\Http\AttachmentDownload;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** `downloadOperationsReportAttachment` (FR-023). The route already requires `report.view`. */
final class OperationsReportAttachmentController
{
    public function show(string $reportId, string $attachmentId, GetReportAttachmentFileAction $action): StreamedResponse
    {
        $file = $action->handle($reportId, $attachmentId, null);

        return AttachmentDownload::stream($file->path, $file->mimeType, $file->sizeBytes, $file->downloadName);
    }
}
