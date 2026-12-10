<?php

namespace App\Modules\Operations\Events;

use App\Support\Broadcasting\EnvelopedBroadcast;
use Illuminate\Broadcasting\PrivateChannel;

/**
 * `report.status_changed`, operations projection (REALTIME_EVENTS §3.2): a status change or a map-visible
 * edit (S6-D12). No reporter field at all; staff identity is limited to the role.
 */
final class ReportStatusChanged extends EnvelopedBroadcast
{
    /** @param array{latitude: float, longitude: float}|null $location */
    public function __construct(
        private readonly string $reportId,
        private readonly string $status,
        private readonly string $previousStatus,
        private readonly string $changedAt,
        private readonly string $changedByRole,
        private readonly ?string $severity,
        private readonly ?array $location,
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
        return [new PrivateChannel('operations')];
    }

    protected function data(): array
    {
        return [
            'report_id' => $this->reportId,
            'status' => $this->status,
            'previous_status' => $this->previousStatus,
            'changed_at' => $this->changedAt,
            'changed_by_role' => $this->changedByRole,
            'severity' => $this->severity,
            'location' => $this->location,
        ];
    }
}
