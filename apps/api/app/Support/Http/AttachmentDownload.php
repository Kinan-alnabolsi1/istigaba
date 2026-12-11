<?php

namespace App\Support\Http;

use Illuminate\Support\Facades\URL;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Private file download response and 5-minute signed-link builder (S3 A05 report attachments). */
final class AttachmentDownload
{
    public const LINK_MINUTES = 5;

    public const CITIZEN_ROUTE = 'reporting.my-report-attachment';

    public const OPERATIONS_ROUTE = 'operations.report-attachment';

    /** S7-D1: a report attachment of an assignment of the caller's unit. */
    public const FIELD_REPORT_ROUTE = 'field.report-attachment';

    /** S7-D1: the attachment of a field action report, field and operations audiences. */
    public const FIELD_ACTION_ROUTE = 'field.field-action-attachment';

    public const OPERATIONS_FIELD_ACTION_ROUTE = 'operations.field-action-attachment';

    /** Whole file only: a plain stream never answers a Range request with 206. */
    public static function stream(string $path, string $mimeType, int $sizeBytes, string $downloadName): StreamedResponse
    {
        return new StreamedResponse(static function () use ($path): void {
            $handle = fopen($path, 'rb');
            if ($handle === false) {
                return;
            }
            try {
                fpassthru($handle);
            } finally {
                fclose($handle);
            }
        }, 200, [
            'Content-Type' => $mimeType,
            'Content-Length' => (string) $sizeBytes,
            'Content-Disposition' => 'attachment; filename="'.$downloadName.'"',
            'Cache-Control' => 'private, no-store',
            'Accept-Ranges' => 'none',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /** Absolute URL whose signature covers only the path and query, so any API host works. */
    public static function link(string $route, string $reportId, string $attachmentId): string
    {
        return self::signed($route, ['reportId' => $reportId, 'attachmentId' => $attachmentId]);
    }

    /**
     * Same 5-minute relative signature for any download route.
     *
     * @param  array<string, string>  $parameters
     */
    public static function signed(string $route, array $parameters): string
    {
        return url(URL::temporarySignedRoute($route, now()->addMinutes(self::LINK_MINUTES), $parameters, absolute: false));
    }
}
