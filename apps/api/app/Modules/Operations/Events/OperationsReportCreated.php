<?php

namespace App\Modules\Operations\Events;

use App\Modules\Operations\DTOs\OperationsReportSummaryData;
use App\Support\Broadcasting\EnvelopedBroadcast;
use Illuminate\Broadcasting\PrivateChannel;

/**
 * `report.created` (REALTIME_EVENTS §3.1) on `private-operations`. The summary without any reporter name or
 * phone: REALTIME §2 rule 2 wins over §3.1 (S6-D4); Web Ops reads names from REST.
 */
final class OperationsReportCreated extends EnvelopedBroadcast
{
    public const ANONYMOUS_REPORTER = ['is_anonymous' => true, 'display_name' => 'Anonymous Reporter'];

    public function __construct(private readonly OperationsReportSummaryData $report)
    {
        parent::__construct();
    }

    public function broadcastAs(): string
    {
        return 'report.created';
    }

    /** @return list<PrivateChannel> */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('operations')];
    }

    protected function data(): array
    {
        $r = $this->report;

        return [
            'id' => $r->id,
            'source' => $r->source,
            'report_type' => ['id' => $r->type->id, 'category' => $r->type->category, 'name' => $r->type->name],
            'reporter' => $r->reporter->isAnonymous ? self::ANONYMOUS_REPORTER : ['is_anonymous' => false],
            'severity' => $r->severity,
            'priority_score' => $r->priorityScore,
            'status' => $r->status,
            'administrative_area' => $r->administrativeArea,
            'location' => $r->location,
            'location_text' => $r->locationText,
            'waiting_seconds' => 0,
            'created_at' => $r->createdAt->toIso8601ZuluString(),
        ];
    }
}
