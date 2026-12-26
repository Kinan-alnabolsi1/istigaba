<?php

namespace App\Modules\Notifications\Actions;

use App\Modules\Notifications\DTOs\NotificationData;
use App\Modules\Notifications\DTOs\NotificationFilterData;
use App\Modules\Notifications\Enums\NotificationText;
use App\Modules\Notifications\Queries\NotificationQuery;

/**
 * FR-011: the caller's notification centre, newest first, with the unread count (S6-D15). System texts are
 * returned in the request language (S6-D9); free text written by staff is returned as written.
 */
final readonly class ListMyNotificationsAction
{
    public function __construct(private NotificationQuery $notifications) {}

    /** @return array{items: list<NotificationData>, total: int, unread: int} */
    public function handle(string $userId, NotificationFilterData $filters): array
    {
        $page = $this->notifications->page($userId, $filters);
        $page['items'] = array_map(self::localized(...), $page['items']);

        return $page;
    }

    private static function localized(NotificationData $n): NotificationData
    {
        if ($n->type === 'geographic_alert') {
            return $n;
        }
        $text = NotificationText::fromStored($n->title, $n->body);
        if ($text === null) {
            return $n;
        }
        $locale = app()->getLocale();
        $body = $n->body !== null && $n->body === $text->body() ? $text->body($locale) : $n->body;

        return new NotificationData($n->id, $n->type, $n->reportId, $n->alertId, $text->title($locale), $body, $n->isRead, $n->createdAt);
    }
}
