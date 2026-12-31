<?php

namespace App\Modules\Assignments\Events;

use App\Support\Broadcasting\EnvelopedBroadcast;
use Illuminate\Broadcasting\PrivateChannel;

/** Invalidate the operator's list without broadcasting notes, attachment URLs or identities. */
final class FieldActionCreated extends EnvelopedBroadcast
{
    public function __construct(private readonly string $reportId)
    {
        parent::__construct();
    }

    public function broadcastAs(): string
    {
        return 'field_action.created';
    }

    /** @return list<PrivateChannel> */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('operations')];
    }

    protected function data(): array
    {
        return ['report_id' => $this->reportId];
    }
}
