<?php

namespace App\Modules\Notifications\Actions;

use App\Modules\Notifications\Queries\NotificationQuery;
use Carbon\CarbonImmutable;

/**
 * Retention (CLAUDE.md §4): read notifications are deleted after 90 days (configurable). The DBML has no
 * `read_at`, so age counts from `created_at` (S6-D16). Unread notifications are kept.
 */
final readonly class PurgeReadNotificationsAction
{
    public function __construct(private NotificationQuery $notifications) {}

    public function handle(): int
    {
        $days = (int) config('istigaba.retention.read_notifications_days', 90);

        return $this->notifications->purgeReadBefore(CarbonImmutable::now()->subDays($days));
    }
}
