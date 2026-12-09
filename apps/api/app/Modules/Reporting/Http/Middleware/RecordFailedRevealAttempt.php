<?php

namespace App\Modules\Reporting\Http\Middleware;

use App\Modules\Reporting\Actions\RecordFailedRevealAttemptAction;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * `reveal-attempt` (D-29): runs after `auth:api` and around role, permission, throttle, validation and the
 * reveal itself, so every non-2xx outcome of an authenticated caller is recorded (401 has no actor and is
 * not). Recording never changes the response; a recording failure is logged without any request data.
 */
final class RecordFailedRevealAttempt
{
    public function __construct(private readonly RecordFailedRevealAttemptAction $record) {}

    public function handle(Request $request, Closure $next): Response
    {
        /** @var Response $response */
        $response = $next($request);
        $status = $response->getStatusCode();
        $actorId = $request->user()?->getAuthIdentifier();

        if ($status < 400 || $status === 401 || ! is_string($actorId)) {
            return $response;
        }

        try {
            $this->record->handle(
                actorId: $actorId,
                reportId: (string) $request->route('reportId'),
                reason: $request->input('reason'),
                status: $status,
                outcome: self::outcome($response),
                ip: $request->ip(),
            );
        } catch (Throwable $e) {
            Log::error('identity.reveal_failed could not be recorded', ['exception' => $e::class]);
        }

        return $response;
    }

    private static function outcome(Response $response): string
    {
        $body = json_decode((string) $response->getContent(), true);

        return is_array($body) && is_string($body['code'] ?? null) ? $body['code'] : 'http_'.$response->getStatusCode();
    }
}
