<?php

namespace App\Modules\AiDrafts\Http\Middleware;

use Closure;
use Illuminate\Http\Exceptions\PostTooLargeException;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Body caps on /me/ai-drafts (L-1, L-1u, Q5): 6 MiB for the audio upload, 32 KiB for every JSON body
 * (text create, update, confirm) → 413 `payload_too_large`, never a truncation. The edge enforces the
 * same caps (EDGE-413); this is defence in depth and covers local development without Nginx.
 */
final class LimitAiDraftBody
{
    public function handle(Request $request, Closure $next): Response
    {
        $limit = $request->is('api/v1/me/ai-drafts/audio')
            ? (int) config('ai.body_limit_bytes.audio')
            : (int) config('ai.body_limit_bytes.json');

        $length = $request->server->get('CONTENT_LENGTH');
        if (is_numeric($length) && (int) $length > $limit) {
            throw new PostTooLargeException;
        }
        // A body without Content-Length (chunked): measure what was read. Multipart audio is already parsed
        // by PHP, so its chunked case is left to the edge and PHP's post_max_size.
        if (! $request->isJson() && ! str_starts_with((string) $request->headers->get('Content-Type'), 'application/json')) {
            return $next($request);
        }
        if (strlen((string) $request->getContent()) > $limit) {
            throw new PostTooLargeException;
        }

        return $next($request);
    }
}
