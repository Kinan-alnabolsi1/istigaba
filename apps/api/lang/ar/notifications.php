<?php

// Notification text, stored in Arabic when the row is created (S6-D9). Keys must match lang/en/notifications.php.
// Never a reporter identity, a staff name or a unit name (REALTIME_EVENTS §3.9, S7-D7).
return [
    'status_update' => [
        'under_review' => [
            'title' => 'بلاغك قيد المراجعة',
            'body' => 'بدأت غرفة العمليات مراجعة بلاغك.',
        ],
        'en_route' => [
            'title' => 'الوحدة الميدانية في الطريق',
            'body' => 'الوحدة الميدانية المكلّفة في طريقها إلى موقع البلاغ.',
        ],
        'on_site' => [
            'title' => 'الوحدة الميدانية في الموقع',
            'body' => 'وصلت الوحدة الميدانية المكلّفة إلى موقع البلاغ.',
        ],
        'mission_completed' => [
            'title' => 'اكتملت المهمة الميدانية',
            'body' => 'أنهت الوحدة الميدانية مهمتها، وستراجع غرفة العمليات البلاغ لإغلاقه.',
        ],
    ],
    'closure' => [
        'title' => 'تم إغلاق بلاغك',
    ],
    'assignment' => [
        'reporter_assigned' => [
            'title' => 'تم توجيه بلاغك إلى وحدة ميدانية',
            'body' => 'أسندت غرفة العمليات بلاغك إلى وحدة ميدانية مختصة.',
        ],
        'reporter_reassigned' => [
            'title' => 'تم توجيه بلاغك إلى وحدة أخرى',
            'body' => 'أعادت غرفة العمليات توجيه بلاغك إلى وحدة ميدانية أخرى.',
        ],
        'unit_new_mission' => [
            'title' => 'مهمة جديدة لوحدتك',
            'body' => 'أسندت غرفة العمليات بلاغاً جديداً إلى وحدتك.',
        ],
        'unit_mission_reassigned' => [
            'title' => 'أُلغيت مهمة لوحدتك',
            'body' => 'أعادت غرفة العمليات توجيه هذا البلاغ إلى وحدة أخرى. لا يلزم أي إجراء.',
        ],
        'unit_mission_closed' => [
            'title' => 'أُلغيت مهمة لوحدتك',
            'body' => 'أُغلق هذا البلاغ في غرفة العمليات. لا يلزم أي إجراء.',
        ],
    ],
];
