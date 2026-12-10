<?php

namespace App\Modules\Notifications\Events;

use App\Modules\Notifications\DTOs\NotificationData;
use App\Support\Broadcasting\EnvelopedBroadcast;
use Illuminate\Broadcasting\PrivateChannel;

/** `notification.created` (REALTIME_EVENTS §3.9): only to `private-user.{owner}`, contract `Notification`. */
final class NotificationCreated extends EnvelopedBroadcast
{
    public function __construct(private readonly string $userId, private readonly NotificationData $notification)
    {
        parent::__construct();
    }

    public function broadcastAs(): string
    {
        return 'notification.created';
    }

    /** @return list<PrivateChannel> */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('user.'.$this->userId)];
    }

    protected function data(): array
    {
        $n = $this->notification;

        return [
            'id' => $n->id,
            'type' => $n->type,
            'report_id' => $n->reportId,
            'alert_id' => $n->alertId,
            'title' => $n->title,
            'body' => $n->body,
            'is_read' => $n->isRead,
            'created_at' => $n->createdAt->toIso8601ZuluString(),
        ];
    }
}
