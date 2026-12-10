<?php

namespace App\Modules\Notifications\Enums;

/** DBML `notification_type`. Chat messages are never notifications (D-22b). */
enum NotificationType: string
{
    case StatusUpdate = 'status_update';
    case Assignment = 'assignment';
    case Closure = 'closure';
    case GeographicAlert = 'geographic_alert';
}
