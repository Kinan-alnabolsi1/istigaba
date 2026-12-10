<?php

namespace App\Modules\Notifications\Actions;

use App\Modules\Notifications\Queries\NotificationQuery;
use Illuminate\Database\Eloquent\ModelNotFoundException;

/** FR-011: idempotent; another user's notification is not visible (404). */
final readonly class MarkNotificationReadAction
{
    public function __construct(private NotificationQuery $notifications) {}

    public function handle(string $userId, string $notificationId): void
    {
        if (! $this->notifications->markRead($userId, $notificationId)) {
            throw new ModelNotFoundException;
        }
    }
}
