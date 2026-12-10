<?php

namespace App\Modules\Notifications\Actions;

use App\Modules\Notifications\DTOs\NotificationData;
use App\Modules\Notifications\DTOs\NotificationFilterData;
use App\Modules\Notifications\Queries\NotificationQuery;

/** FR-011: the caller's notification centre, newest first, with the unread count (S6-D15). */
final readonly class ListMyNotificationsAction
{
    public function __construct(private NotificationQuery $notifications) {}

    /** @return array{items: list<NotificationData>, total: int, unread: int} */
    public function handle(string $userId, NotificationFilterData $filters): array
    {
        return $this->notifications->page($userId, $filters);
    }
}
