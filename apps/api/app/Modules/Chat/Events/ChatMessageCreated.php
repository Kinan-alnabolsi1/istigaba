<?php

namespace App\Modules\Chat\Events;

use App\Support\Broadcasting\EnvelopedBroadcast;
use Illuminate\Broadcasting\PrivateChannel;

/** One shared hint. Both audiences retrieve their own projection through authenticated REST. */
final class ChatMessageCreated extends EnvelopedBroadcast
{
    public function __construct(private readonly string $reportId, private readonly int $id)
    {
        parent::__construct();
    }

    public function broadcastAs(): string
    {
        return 'chat.message.created';
    }

    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel('report-chat.'.$this->reportId);
    }

    /** @return array{id:int,report_id:string} */
    protected function data(): array
    {
        return ['id' => $this->id, 'report_id' => $this->reportId];
    }
}
