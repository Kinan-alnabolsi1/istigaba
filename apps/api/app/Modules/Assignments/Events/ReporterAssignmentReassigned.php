<?php

namespace App\Modules\Assignments\Events;

use App\Support\Broadcasting\EnvelopedBroadcast;
use Illuminate\Broadcasting\PrivateChannel;

/** `assignment.reassigned` for the reporter (§3.4): `{report_id, status}` only. */
final class ReporterAssignmentReassigned extends EnvelopedBroadcast
{
    public function __construct(
        private readonly string $reporterId,
        private readonly string $reportId,
    ) {
        parent::__construct();
    }

    public function broadcastAs(): string
    {
        return 'assignment.reassigned';
    }

    /** @return list<PrivateChannel> */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('user.'.$this->reporterId)];
    }

    protected function data(): array
    {
        return ['report_id' => $this->reportId, 'status' => 'assigned'];
    }
}
