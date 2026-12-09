<?php

namespace App\Modules\Reporting\Http\Middleware;

use Closure;
use Illuminate\Http\Exceptions\PostTooLargeException;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class ValidateReportUploadSize
{
    public const MAX_BODY_BYTES = 252 * 1024 * 1024;

    public function handle(Request $request, Closure $next): Response
    {
        // FastCGI supplies the body length even if PHP discarded the parsed form.
        // The edge must enforce the same cap on requests with no Content-Length.
        if ($request->isMethod('POST') && $request->is('api/v1/me/reports')) {
            $type = trim(explode(';', $request->headers->get('Content-Type', ''), 2)[0]);
            $length = $request->server->get('CONTENT_LENGTH');
            if (strcasecmp($type, 'multipart/form-data') === 0 && is_numeric($length) && $length > self::MAX_BODY_BYTES) {
                throw new PostTooLargeException;
            }
        }

        return $next($request);
    }
}
