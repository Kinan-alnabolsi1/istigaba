<?php

/*
| Rate limits (NFR-011), approved table in apps/api/CLAUDE.md. Keyed per user when
| authenticated, per IP otherwise. Exceeding a limit returns 429 `rate_limited` + Retry-After.
| The login lockout (5 failures within 15 minutes, per account and per IP) is separate and
| returns 429 `account_locked` (docs/plans/S1.md §2.6).
*/

return [

    'login' => ['per_minute' => (int) env('RATE_LOGIN_PER_MINUTE', 10)],

    'refresh' => ['per_minute' => (int) env('RATE_REFRESH_PER_MINUTE', 30)],

    'location' => ['per_minute' => (int) env('RATE_LOCATION_PER_MINUTE', 10)],

    // FR-001. Registration is public, so the key is the network address, never a citizen's allowance.
    'register' => [
        'per_hour' => (int) env('RATE_REGISTER_PER_HOUR', 15),
        'per_day' => (int) env('RATE_REGISTER_PER_DAY', 45),
    ],

    // FR-006/007/013/014. One citizen allowance. SOS also has a short burst limit.
    'report' => [
        'per_hour' => (int) env('RATE_REPORT_PER_HOUR', 15),
        'per_day' => (int) env('RATE_REPORT_PER_DAY', 45),
    ],
    'sos' => ['per_minute' => (int) env('RATE_SOS_PER_MINUTE', 5)],

    // FR-037: identity reveal, per administrator (failed attempts count too).
    'identity_reveal' => ['per_hour' => (int) env('RATE_IDENTITY_REVEAL_PER_HOUR', 10)],

    // FR-033 submitFieldAction (S7-G7), per representative.
    'field_action' => ['per_hour' => (int) env('RATE_FIELD_ACTION_PER_HOUR', 30)],

    // FR-025 attempts per sender and report, shared by both send routes.
    'chat_send' => ['per_minute' => (int) env('RATE_CHAT_SEND_PER_MINUTE', 30)],

    'export' => ['per_hour' => (int) env('RATE_EXPORT_PER_HOUR', 5)],

    'authenticated' => ['per_minute' => (int) env('RATE_AUTHENTICATED_PER_MINUTE', 120)],

    'unauthenticated' => ['per_minute' => (int) env('RATE_UNAUTHENTICATED_PER_MINUTE', 60)],

    'lockout' => [
        'max_failures' => (int) env('LOGIN_LOCKOUT_MAX_FAILURES', 5),
        'window_minutes' => (int) env('LOGIN_LOCKOUT_WINDOW_MINUTES', 15),
        'lock_minutes' => (int) env('LOGIN_LOCKOUT_MINUTES', 15),
    ],

];
