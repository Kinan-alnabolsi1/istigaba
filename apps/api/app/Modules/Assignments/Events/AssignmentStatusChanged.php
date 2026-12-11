<?php

namespace App\Modules\Assignments\Events;

use App\Support\Broadcasting\EnvelopedBroadcast;
use Illuminate\Broadcasting\PrivateChannel;

/** `assignment.status_changed` (§3.5): mission step, or `cancelled` on early closure (D-03, S7-G6). No personal data. */
final class AssignmentStatusChanged extends EnvelopedBroadcast
{
    public function __construct(
        private readonly int $fieldUnitId,
        private readonly string $assignmentId,
        private readonly string $reportId,
        private readonly string $missionStatus,
        private readonly string $stageAt,
        private readonly string $reportStatus,
    ) {
        parent::__construct();
    }

    public function broadcastAs(): string
    {
        return 'assignment.status_changed';
    }

    /** @return list<PrivateChannel> */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('operations'), new PrivateChannel('field-unit.'.$this->fieldUnitId)];
    }

    protected function data(): array
    {
        return [
            'assignment_id' => $this->assignmentId,
            'report_id' => $this->reportId,
            'mission_status' => $this->missionStatus,
            'stage_at' => $this->stageAt,
            'report_status' => $this->reportStatus,
        ];
    }
}
