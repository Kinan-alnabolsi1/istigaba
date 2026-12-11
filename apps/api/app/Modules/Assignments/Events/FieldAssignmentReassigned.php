<?php

namespace App\Modules\Assignments\Events;

use App\Modules\Assignments\DTOs\FieldAssignmentData;
use App\Modules\Assignments\Support\AssignmentPayload;
use App\Support\Broadcasting\EnvelopedBroadcast;
use Illuminate\Broadcasting\PrivateChannel;

/** `assignment.reassigned` for the new unit (§3.4): same data as `assignment.created`. */
final class FieldAssignmentReassigned extends EnvelopedBroadcast
{
    public function __construct(
        private readonly int $fieldUnitId,
        private readonly FieldAssignmentData $assignment,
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
        return AssignmentPayload::fieldSummary($this->assignment);
    }
}
