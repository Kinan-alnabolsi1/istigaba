<?php

namespace App\Modules\Notifications\Actions;

use App\Modules\Notifications\Queries\NotificationQuery;

/** FR-011: marks every unread notification of the caller as read (204 even when none is unread). */
final readonly class MarkAllNotificationsReadAction
{
    public function __construct(private NotificationQuery $notifications) {}

    public function handle(string $userId): void
    {
        $this->notifications->markAllRead($userId);
    }
}
