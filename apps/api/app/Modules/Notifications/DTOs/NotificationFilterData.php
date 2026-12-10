<?php

namespace App\Modules\Notifications\DTOs;

use App\Modules\Notifications\Enums\NotificationType;

/** `listMyNotifications` filters (FR-011). */
final readonly class NotificationFilterData
{
    public function __construct(
        public ?bool $isRead,
        public ?NotificationType $type,
        public int $page,
        public int $perPage,
    ) {}
}
