<?php

namespace App\Modules\Reporting\Events;

use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;

/** Internal report.created event. The public broadcast belongs to S6. */
final readonly class ReportCreated implements ShouldDispatchAfterCommit
{
    public function __construct(public string $reportId) {}
}
