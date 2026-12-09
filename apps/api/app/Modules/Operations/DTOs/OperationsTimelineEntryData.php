<?php

namespace App\Modules\Operations\DTOs;

use Carbon\CarbonImmutable;

final readonly class OperationsTimelineEntryData
{
    public function __construct(
        public string $status,
        public CarbonImmutable $changedAt,
        public string $changedByRole,
        public ?StaffRefData $changedBy,
        public ?string $note,
    ) {}
}
