<?php

namespace App\Modules\Notifications\Http\Resources;

use App\Modules\Notifications\DTOs\NotificationData;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Contract `Notification`: the caller's own notification, the same shape for every role (S6-D22). */
final class MeNotificationResource extends JsonResource
{
    public function __construct(NotificationData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        /** @var NotificationData $n */
        $n = $this->resource;

        return [
            'id' => $n->id,
            'type' => $n->type,
            'report_id' => $n->reportId,
            'alert_id' => $n->alertId,
            'title' => $n->title,
            'body' => $n->body,
            'is_read' => $n->isRead,
            'created_at' => $n->createdAt->toISOString(),
        ];
    }
}
