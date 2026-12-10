<?php

namespace App\Modules\Notifications\Queries;

use App\Modules\Notifications\DTOs\NotificationData;
use App\Modules\Notifications\DTOs\NotificationFilterData;
use App\Modules\Notifications\Models\Notification;
use Carbon\CarbonImmutable;
use Illuminate\Support\Str;

/** Notification reads and writes, always scoped to one owner (FR-011: own notifications only). */
final class NotificationQuery
{
    /** @return array{items: list<NotificationData>, total: int, unread: int} */
    public function page(string $userId, NotificationFilterData $filters): array
    {
        $query = Notification::query()->where('user_id', $userId)
            ->when($filters->isRead !== null, fn ($q) => $q->where('is_read', $filters->isRead))
            ->when($filters->type !== null, fn ($q) => $q->where('type', $filters->type?->value));
        $total = (clone $query)->count();
        $rows = $query->orderByDesc('created_at')->orderByDesc('id')->forPage($filters->page, $filters->perPage)->get();

        return [
            'items' => $rows->map(fn (Notification $n): NotificationData => self::toData($n))->values()->all(),
            'total' => $total,
            'unread' => $this->unreadCount($userId),
        ];
    }

    public function unreadCount(string $userId): int
    {
        return Notification::query()->where('user_id', $userId)->where('is_read', false)->count();
    }

    /** True when the notification exists and belongs to the user (read or not). */
    public function markRead(string $userId, string $notificationId): bool
    {
        if (! Str::isUuid($notificationId)) {
            return false;
        }
        $row = Notification::query()->where('user_id', $userId)->whereKey($notificationId)->first();
        if ($row === null) {
            return false;
        }
        if (! $row->is_read) {
            $row->is_read = true;
            $row->save();
        }

        return true;
    }

    public function markAllRead(string $userId): void
    {
        Notification::query()->where('user_id', $userId)->where('is_read', false)->update(['is_read' => true]);
    }

    public function purgeReadBefore(CarbonImmutable $cutoff): int
    {
        return Notification::query()->where('is_read', true)->where('created_at', '<', $cutoff)->delete();
    }

    public static function toData(Notification $n): NotificationData
    {
        return new NotificationData($n->id, $n->type, $n->report_id, $n->alert_id, $n->title, $n->body, $n->is_read, $n->created_at);
    }
}
