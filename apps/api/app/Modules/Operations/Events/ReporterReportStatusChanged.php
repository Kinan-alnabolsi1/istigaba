<?php

namespace App\Modules\Operations\Events;

use App\Support\Broadcasting\EnvelopedBroadcast;
use Illuminate\Broadcasting\PrivateChannel;

/**
 * `report.status_changed`, reporter projection (REALTIME_EVENTS §3.2): `{report_id, status, changed_at}` only,
 * on the reporter's own channel; no staff identity, no notes. Sent for anonymous reports too (FR-038).
 */
final class ReporterReportStatusChanged extends EnvelopedBroadcast
{
    public function __construct(
        private readonly string $reporterId,
        private readonly string $reportId,
        private readonly string $status,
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
        return [new PrivateChannel('user.'.$this->reporterId)];
    }

    protected function data(): array
    {
        return ['report_id' => $this->reportId, 'status' => $this->status, 'changed_at' => $this->changedAt];
    }
}
