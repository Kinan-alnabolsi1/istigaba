<?php

namespace App\Modules\Notifications\DTOs;

use Carbon\CarbonImmutable;

/** Contract `Notification`: the caller's own notification (FR-011). */
final readonly class NotificationData
{
    public function __construct(
        public string $id,
        public string $type,
        public ?string $reportId,
        public ?string $alertId,
        public string $title,
        public ?string $body,
        public bool $isRead,
        public CarbonImmutable $createdAt,
    ) {}
}
