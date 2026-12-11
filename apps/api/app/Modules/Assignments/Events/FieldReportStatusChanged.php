<?php

namespace App\Modules\Assignments\Events;

use App\Support\Broadcasting\EnvelopedBroadcast;
use Illuminate\Broadcasting\PrivateChannel;

/** `report.status_changed`, field projection (§3.2) on the unit holding the assignment: no reporter field, no map data. */
final class FieldReportStatusChanged extends EnvelopedBroadcast
{
    public function __construct(
        private readonly int $fieldUnitId,
        private readonly string $reportId,
        private readonly string $assignmentId,
        private readonly string $status,
        private readonly string $previousStatus,
        private readonly string $changedAt,
    ) {
        parent::__construct();
    }

    public function broadcastAs(): string
    {
        return 'report.status_changed';
    }

    /** @return list<PrivateChannel> */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('field-unit.'.$this->fieldUnitId)];
    }

    protected function data(): array
    {
        return [
            'report_id' => $this->reportId,
            'assignment_id' => $this->assignmentId,
            'status' => $this->status,
            'previous_status' => $this->previousStatus,
            'changed_at' => $this->changedAt,
        ];
    }
}
