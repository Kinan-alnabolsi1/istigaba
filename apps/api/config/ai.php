<?php

/*
| S8 AI assistant (docs/plans/S8.md §3.2, §3.6, §3.7, §3.8). The assistant stays unavailable to citizens
| (503 + manual-report fallback) until the owner approves activation (G-ACTIVATE).
*/

return [

    'enabled' => (bool) env('AI_ASSISTANT_ENABLED', false),

    // Loopback only (apps/ai-service binds 127.0.0.1).
    'service_url' => env('AI_SERVICE_URL', 'http://127.0.0.1:8001'),

    'internal_key' => env('AI_INTERNAL_KEY', ''),

    // Server deadlines in seconds, counted from public/index.php (T-START). Q10, approved.
    'deadline_seconds' => [
        'audio' => 60,
        'text' => 15,
    ],

    // Per-call limits (§3.6): every call gets the connect timeout and a total timeout of
    // min(cap, remaining − write reserve); with less than min_call left no call is made.
    'connect_timeout_seconds' => 1,
    'transcribe_cap_seconds' => 40,
    'extract_cap_seconds' => 6,
    'write_reserve_seconds' => 2,
    'min_call_seconds' => 1,

    // Extraction retry (§3.6): once, after a connect-phase failure or a `busy` reply within
    // busy_retry_window_seconds of the attempt's start, and only with retry_min_remaining_seconds left.
    'busy_retry_window_seconds' => 1,
    'retry_min_remaining_seconds' => 8,

    // Request body caps (L-1, L-1u, Q5): enforced at the edge and by middleware (S8 A5).
    'body_limit_bytes' => [
        'audio' => 6 * 1024 * 1024,
        'json' => 32 * 1024,
    ],

    // Draft retention clock (R-CLOCK option C): expires_at = DB now() + retention_hours.
    'retention_hours' => 168,

];
