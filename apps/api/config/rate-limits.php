<?php

/*
| Rate limits (NFR-011), approved table in apps/api/CLAUDE.md. Keyed per user when
| authenticated, per IP otherwise. Exceeding a limit returns 429 `rate_limited` + Retry-After.
| The login lockout (5 failures within 15 minutes, per account and per IP) is separate and
| returns 429 `account_locked` (docs/plans/S1.md §2.6).
*/

return [

    'login' => ['per_minute' => (int) env('RATE_LOGIN_PER_MINUTE', 10)],

    'register' => ['per_hour' => (int) env('RATE_REGISTER_PER_HOUR', 5)],

    'refresh' => ['per_minute' => (int) env('RATE_REFRESH_PER_MINUTE', 30)],

    'location' => ['per_minute' => (int) env('RATE_LOCATION_PER_MINUTE', 10)],

    // FR-006: SOS create, per user. Idempotent replays are not counted (D-10, S5).
    'sos' => [
        'per_minute' => (int) env('RATE_SOS_PER_MINUTE', 3),
        'per_hour' => (int) env('RATE_SOS_PER_HOUR', 10),
    ],

    'manual_report' => [
        'per_hour' => (int) env('RATE_MANUAL_REPORT_PER_HOUR', 10),
        'per_day' => (int) env('RATE_MANUAL_REPORT_PER_DAY', 30),
    ],

    // FR-013/FR-014 AI drafts (text + voice share it), per user. Only requests whose AI call ran or may
    // have run are counted (S8 §3.7, A-6).
    'ai_draft' => ['per_hour' => (int) env('RATE_AI_DRAFT_PER_HOUR', 10)],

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
