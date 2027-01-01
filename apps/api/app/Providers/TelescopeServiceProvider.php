<?php

namespace App\Providers;

use Laravel\Telescope\Telescope;
use Laravel\Telescope\TelescopeApplicationServiceProvider;

/**
 * Telescope runs only when APP_ENV=local (registered from AppServiceProvider, CLAUDE.md §11).
 * Even locally it must not record secrets or personal data (H6).
 */
final class TelescopeServiceProvider extends TelescopeApplicationServiceProvider
{
    public function register(): void
    {
        // Exclude the whole request, including SQL bindings and nested message history.
        config(['telescope.ignore_paths' => [
            ...config('telescope.ignore_paths', []),
            'api/v1/*/reports/*/chat-messages*',
            'api/v1/auth/register*',
            'api/v1/auth/registration-code',
            'api/v1/admin/users/*/identity*',
            'api/v1/me/identity*',
            'api/v1/operations/reports/*/citizen*',
            'api/v1/operations/alerts*',
            'api/v1/operations/statistics/*',
            'api/v1/operations/exports*',
            'api/v1/me/area-alerts*',
        ]]);

        Telescope::hideRequestHeaders([
            'authorization', 'cookie', 'x-csrf-token', 'x-xsrf-token', 'idempotency-key', 'x-internal-key',
        ]);

        Telescope::hideRequestParameters([
            'otp', 'id_front', 'id_back', 'portrait',
            'password', 'password_confirmation', 'current_password', 'new_password',
            'refresh_token', 'access_token', 'token', 'phone', 'email', 'reason',
            'location', 'latitude', 'longitude',
        ]);

        Telescope::hideResponseParameters(['access_token', 'refresh_token', 'phone', 'email']);
    }

    /** Local only, so the dashboard is open to anyone who can reach the dev machine. */
    protected function gate(): void
    {
        // No gate: the provider is never registered outside APP_ENV=local.
    }
}
