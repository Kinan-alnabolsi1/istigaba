<?php

namespace App\Support\Http;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * `no-store` route middleware: sets `Cache-Control: no-store` (and `Pragma: no-cache` for old proxies) on every
 * response of the route, success and error alike. Used for sensitive responses such as the identity reveal
 * (FR-037). Place it first so 401 responses are covered too.
 */
final class NoStore
{
    public function handle(Request $request, Closure $next): Response
    {
        /** @var Response $response */
        $response = $next($request);
        $response->headers->set('Cache-Control', 'no-store, private');
        $response->headers->set('Pragma', 'no-cache');

        return $response;
    }
}
