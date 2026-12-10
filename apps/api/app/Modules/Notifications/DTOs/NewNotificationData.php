<?php

namespace App\Modules\Notifications\DTOs;

use App\Modules\Notifications\Enums\NotificationType;

/**
 * A notification to store for one user (FR-011, FR-038). `title`/`body` are stored text (S6-D9) and must
 * never contain a reporter identity or a staff name (REALTIME_EVENTS §3.9).
 */
final readonly class NewNotificationData
{
    public function __construct(
        public string $userId,
        public NotificationType $type,
        public string $title,
        public ?string $body = null,
        public ?string $reportId = null,
        public ?string $alertId = null,
    ) {}
}
