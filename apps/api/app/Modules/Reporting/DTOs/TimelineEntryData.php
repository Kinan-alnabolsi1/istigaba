<?php

namespace App\Modules\Reporting\DTOs;

use Carbon\CarbonImmutable;

/** Citizen timeline row: status and time only, never staff or notes. */
final readonly class TimelineEntryData
{
    public function __construct(
        public string $status,
        public CarbonImmutable $changedAt,
    ) {}
}
