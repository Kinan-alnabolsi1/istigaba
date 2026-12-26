<?php

namespace App\Modules\Notifications\Events;

use App\Modules\Notifications\DTOs\AreaAlertData;
use App\Support\Broadcasting\EnvelopedBroadcast;
use Illuminate\Broadcasting\PrivateChannel;

final class GeographicAlertReceived extends EnvelopedBroadcast
{
    public function __construct(private readonly string $owner, private readonly AreaAlertData $alert, private readonly string $notificationId)
    {
        parent::__construct();
    }

    public function broadcastAs(): string
    {
        return 'geographic_alert.received';
    }

    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel('user.'.$this->owner);
    }

    protected function data(): array
    {
        return $this->alert->publicFields() + ['notification_id' => $this->notificationId];
    }
}
