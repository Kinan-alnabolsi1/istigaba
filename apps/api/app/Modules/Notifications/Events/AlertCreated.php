<?php

namespace App\Modules\Notifications\Events;

use App\Support\Broadcasting\EnvelopedBroadcast;
use Illuminate\Broadcasting\PrivateChannel;

// Private operations requires report.view. Only authorized REST may return the staff identity.
final class AlertCreated extends EnvelopedBroadcast
{
    public function __construct(private readonly string $id)
    {
        parent::__construct();
    }

    public function broadcastAs(): string
    {
        return 'alert.created';
    }

    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel('operations');
    }

    protected function data(): array
    {
        return ['id' => $this->id];
    }
}
