<?php

/*
| Idempotency keys for critical creations (D-10). Kept in the application cache only (the ERD has no
| column for them). A stored entry is the created resource id, nothing else (H6).
*/

return [

    // How long a key replays its original result after a successful creation.
    'ttl_hours' => (int) env('IDEMPOTENCY_TTL_HOURS', 24),

    // How long a second request with the same key waits for the first one to finish.
    'lock_wait_seconds' => (int) env('IDEMPOTENCY_LOCK_WAIT_SECONDS', 10),

    // Upper bound on how long a creation may hold the key's lock.
    'lock_seconds' => (int) env('IDEMPOTENCY_LOCK_SECONDS', 15),

];
