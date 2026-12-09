<?php

namespace App\Modules\Reporting\Actions;

use App\Modules\Reporting\DTOs\AttachmentFileData;
use App\Modules\Reporting\Models\Report;
use App\Modules\Reporting\Models\ReportAttachment;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Locates one stored attachment for a download (S3 A05). `$ownerId` scopes the lookup to the
 * citizen's own report; null is for an audience the route already authorized by permission.
 * A missing, foreign or mismatched report/attachment is the same 404.
 */
final class GetReportAttachmentFileAction
{
    public function handle(string $reportId, string $attachmentId, ?string $ownerId): AttachmentFileData
    {
        if (! Str::isUuid($reportId) || ! Str::isUuid($attachmentId)) {
            throw new ModelNotFoundException;
        }

        $attachment = ReportAttachment::query()
            ->whereKey($attachmentId)
            ->where('report_id', $reportId)
            ->whereExists(fn ($q) => $q->selectRaw('1')->from((new Report)->getTable())
                ->whereColumn('reports.id', 'report_attachments.report_id')
                ->when($ownerId !== null, fn ($owner) => $owner->where('reports.reporter_id', $ownerId)))
            ->first();
        if ($attachment === null) {
            throw new ModelNotFoundException;
        }

        $disk = Storage::disk('local');
        if (! $disk->exists($attachment->file_url)) {
            // Authorized access to lost bytes is a server fault, never a 404 that hides it.
            throw new RuntimeException('A stored report attachment is missing.');
        }
        $extension = pathinfo($attachment->file_url, PATHINFO_EXTENSION) ?: 'bin';

        return new AttachmentFileData(
            $disk->path($attachment->file_url),
            $attachment->mime_type ?? 'application/octet-stream',
            (int) $disk->size($attachment->file_url),
            "attachment-{$attachment->id}.{$extension}",
        );
    }
}
