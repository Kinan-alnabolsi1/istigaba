<?php

namespace App\Modules\Assignments\Events;

use App\Modules\Assignments\DTOs\AssignmentData;
use App\Modules\Assignments\Support\AssignmentPayload;
use App\Support\Broadcasting\EnvelopedBroadcast;
use Illuminate\Broadcasting\PrivateChannel;

/** `assignment.reassigned`, operations projection (§3.4). */
final class OperationsAssignmentReassigned extends EnvelopedBroadcast
{
    public function __construct(
        private readonly AssignmentData $cancelled,
        private readonly AssignmentData $assignment,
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
        return [new PrivateChannel('operations')];
    }

    protected function data(): array
    {
        return [
            'report_id' => $this->assignment->reportId,
            'cancelled_assignment' => AssignmentPayload::operationsEvent($this->cancelled),
            'assignment' => AssignmentPayload::operationsEvent($this->assignment),
            'report_status' => 'assigned',
        ];
    }
}
