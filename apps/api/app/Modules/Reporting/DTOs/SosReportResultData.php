<?php

namespace App\Modules\Reporting\DTOs;

/** Result of `createSosReport`: the report and whether it was an idempotent replay (200) or new (201). */
final readonly class SosReportResultData
{
    public function __construct(
        public CitizenReportData $report,
        public bool $replayed,
    ) {}
}
