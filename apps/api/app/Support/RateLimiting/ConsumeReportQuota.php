<?php

namespace App\Support\RateLimiting;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** After Citizen auth and the SOS burst check, before report validation. */
final readonly class ConsumeReportQuota
{
    public function __construct(private ReportQuota $quota) {}

    public function handle(Request $request, Closure $next): Response
    {
        if ($request->attributes->get('istigaba.sos_replay') !== true) {
            $this->quota->reserve((string) $request->user()->getAuthIdentifier());
        }

        return $next($request);
    }
}
