<?php

namespace App\Modules\Assignments\DTOs;

use App\Modules\Operations\DTOs\StaffRefData;
use Carbon\CarbonImmutable;

/** Contract `Assignment` (operations view, FR-026). Staff identity only; nothing about the reporter. */
final readonly class AssignmentData
{
    public function __construct(
        public string $id,
        public string $reportId,
        public UnitRefData $fieldUnit,
        public StaffRefData $assignedBy,
        public string $missionStatus,
        public CarbonImmutable $assignedAt,
        public ?CarbonImmutable $enRouteAt,
        public ?CarbonImmutable $onSiteAt,
        public ?CarbonImmutable $completedAt,
        public ?CarbonImmutable $cancelledAt,
    ) {}

    public function isActive(): bool
    {
        return $this->missionStatus !== 'cancelled';
    }
}
