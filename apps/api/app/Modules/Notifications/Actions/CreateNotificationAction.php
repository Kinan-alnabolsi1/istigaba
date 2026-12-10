<?php

namespace App\Modules\Notifications\Actions;

use App\Modules\Notifications\DTOs\NewNotificationData;
use App\Modules\Notifications\DTOs\NotificationData;
use App\Modules\Notifications\Events\NotificationCreated;
use App\Modules\Notifications\Models\Notification;
use App\Modules\Notifications\Queries\NotificationQuery;

/**
 * Stores one in-app notification (FR-011, FR-038, D-32) inside the caller's transaction and announces it on
 * the owner's private channel after commit. A rolled-back transition leaves neither a row nor an event.
 */
final class CreateNotificationAction
{
    public function handle(NewNotificationData $new): NotificationData
    {
        $row = Notification::query()->create([
            'user_id' => $new->userId,
            'type' => $new->type->value,
            'report_id' => $new->reportId,
            'alert_id' => $new->alertId,
            'title' => $new->title,
            'body' => $new->body,
            'is_read' => false,
        ]);
        $data = NotificationQuery::toData($row->refresh());

        event(new NotificationCreated($new->userId, $data));

        return $data;
    }
}
