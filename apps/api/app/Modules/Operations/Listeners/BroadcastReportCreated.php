<?php

namespace App\Modules\Operations\Listeners;

use App\Modules\Operations\Events\OperationsReportCreated;
use App\Modules\Operations\Queries\OperationsReportQuery;
use App\Modules\Reporting\Events\ReportCreated;

/**
 * Turns the internal `ReportCreated` (dispatched after commit by manual, SOS and, in S8, AI creation) into the
 * public `report.created` broadcast (S6-D1, NFR-002, NFR-004).
 */
final readonly class BroadcastReportCreated
{
    public function __construct(private OperationsReportQuery $reports) {}

    public function handle(ReportCreated $event): void
    {
        $report = $this->reports->find($event->reportId);
        if ($report !== null) {
            event(new OperationsReportCreated($report->summary));
        }
    }
}
