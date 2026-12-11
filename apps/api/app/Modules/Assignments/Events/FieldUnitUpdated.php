<?php

namespace App\Modules\Assignments\Events;

use App\Modules\Assignments\DTOs\FieldUnitData;
use App\Modules\Assignments\Support\AssignmentPayload;
use App\Support\Broadcasting\EnvelopedBroadcast;
use Illuminate\Broadcasting\PrivateChannel;

/** `field_unit.updated` (§3.6): the contract `FieldUnit`, unit data only (never a citizen location). */
final class FieldUnitUpdated extends EnvelopedBroadcast
{
    public function __construct(
        private readonly FieldUnitData $unit,
    ) {
        parent::__construct();
    }

    public function broadcastAs(): string
    {
        return 'field_unit.updated';
    }

    /** @return list<PrivateChannel> */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('operations')];
    }

    protected function data(): array
    {
        return AssignmentPayload::unit($this->unit);
    }
}
