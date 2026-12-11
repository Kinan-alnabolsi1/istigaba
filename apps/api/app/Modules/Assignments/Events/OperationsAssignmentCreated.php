<?php

namespace App\Modules\Assignments\Events;

use App\Modules\Assignments\DTOs\AssignmentData;
use App\Modules\Assignments\Support\AssignmentPayload;
use App\Support\Broadcasting\EnvelopedBroadcast;
use Illuminate\Broadcasting\PrivateChannel;

/** `assignment.created`, operations projection (REALTIME_EVENTS §3.3): the contract `Assignment` without `assigned_by` (S7-D18). */
final class OperationsAssignmentCreated extends EnvelopedBroadcast
{
    public function __construct(
        private readonly AssignmentData $assignment,
    ) {
        parent::__construct();
    }

    public function broadcastAs(): string
    {
        return 'assignment.created';
    }

    /** @return list<PrivateChannel> */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('operations')];
    }

    protected function data(): array
    {
        return AssignmentPayload::operationsEvent($this->assignment);
    }
}
