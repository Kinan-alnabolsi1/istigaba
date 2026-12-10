<?php

// Notification text, stored in Arabic when the row is created (S6-D9). Keys must match lang/en/notifications.php.
// Never a reporter identity or a staff name (REALTIME_EVENTS §3.9).
return [
    'status_update' => [
        'under_review' => [
            'title' => 'بلاغك قيد المراجعة',
            'body' => 'بدأت غرفة العمليات مراجعة بلاغك.',
        ],
    ],
    'closure' => [
        'title' => 'تم إغلاق بلاغك',
    ],
];
