<?php

namespace App\Modules\Assignments\Events;

use App\Modules\Assignments\DTOs\FieldAssignmentData;
use App\Modules\Assignments\Support\AssignmentPayload;
use App\Support\Broadcasting\EnvelopedBroadcast;
use Illuminate\Broadcasting\PrivateChannel;

/** `assignment.created` for the new unit (§3.3): `FieldAssignmentSummary`, no reporter at all. */
final class FieldAssignmentCreated extends EnvelopedBroadcast
{
    public function __construct(
        private readonly int $fieldUnitId,
        private readonly FieldAssignmentData $assignment,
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
        return [new PrivateChannel('field-unit.'.$this->fieldUnitId)];
    }

    protected function data(): array
    {
        return AssignmentPayload::fieldSummary($this->assignment);
    }
}
