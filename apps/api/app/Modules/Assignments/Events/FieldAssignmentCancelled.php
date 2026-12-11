<?php

namespace App\Modules\Assignments\Events;

use App\Support\Broadcasting\EnvelopedBroadcast;
use Illuminate\Broadcasting\PrivateChannel;

/** `assignment.reassigned` for the old unit (§3.4): only what it already had, the cancellation. */
final class FieldAssignmentCancelled extends EnvelopedBroadcast
{
    public function __construct(
        private readonly int $fieldUnitId,
        private readonly string $assignmentId,
        private readonly string $reportId,
        private readonly string $cancelledAt,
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
        return [new PrivateChannel('field-unit.'.$this->fieldUnitId)];
    }

    protected function data(): array
    {
        return [
            'assignment_id' => $this->assignmentId,
            'report_id' => $this->reportId,
            'mission_status' => 'cancelled',
            'cancelled_at' => $this->cancelledAt,
        ];
    }
}
