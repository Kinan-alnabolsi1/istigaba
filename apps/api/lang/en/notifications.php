<?php

// English notification text (rows are stored in Arabic and translated on read, S6-D9).
return [
    'status_update' => [
        'under_review' => [
            'title' => 'Your report is under review',
            'body' => 'The operations room has started reviewing your report.',
        ],
        'en_route' => [
            'title' => 'The field unit is on its way',
            'body' => 'The assigned field unit is on its way to the reported location.',
        ],
        'on_site' => [
            'title' => 'The field unit is on site',
            'body' => 'The assigned field unit has reached the reported location.',
        ],
        'mission_completed' => [
            'title' => 'The field mission is complete',
            'body' => 'The field unit has finished its mission; the operations room will review the report for closing.',
        ],
    ],
    'closure' => [
        'title' => 'Your report was closed',
    ],
    'assignment' => [
        'reporter_assigned' => [
            'title' => 'Your report was sent to a field unit',
            'body' => 'The operations room assigned your report to a responsible field unit.',
        ],
        'reporter_reassigned' => [
            'title' => 'Your report was sent to another unit',
            'body' => 'The operations room reassigned your report to another field unit.',
        ],
        'unit_new_mission' => [
            'title' => 'New mission for your unit',
            'body' => 'The operations room assigned a new report to your unit.',
        ],
        'unit_mission_reassigned' => [
            'title' => 'Your unit\'s mission was cancelled',
            'body' => 'The operations room reassigned this report to another unit. No action needed.',
        ],
        'unit_mission_closed' => [
            'title' => 'Your unit\'s mission was cancelled',
            'body' => 'The operations room closed this report. No action needed.',
        ],
    ],
];
