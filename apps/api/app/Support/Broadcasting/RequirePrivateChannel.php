<?php

namespace App\Support\Broadcasting;

use Closure;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * There is no public channel (REALTIME_EVENTS §1): the authorization endpoint signs only `private-` channel
 * names, so a client cannot obtain a signature for the bare name of a private channel.
 */
final class RequirePrivateChannel
{
    public function handle(Request $request, Closure $next): Response
    {
        $channel = $request->input('channel_name');
        if (! is_string($channel) || ! str_starts_with($channel, 'private-')) {
            throw new AuthorizationException;
        }

        return $next($request);
    }
}
