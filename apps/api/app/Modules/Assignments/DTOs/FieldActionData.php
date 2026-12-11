<?php

namespace App\Modules\Assignments\DTOs;

use App\Modules\Operations\DTOs\StaffRefData;
use Carbon\CarbonImmutable;

/** Contract `FieldAction` (FR-033). The storage path never leaves the module; only `hasAttachment`. */
final readonly class FieldActionData
{
    public function __construct(
        public string $id,
        public string $assignmentId,
        public string $reportId,
        public StaffRefData $submittedBy,
        public string $actionTaken,
        public bool $hasAttachment,
        public CarbonImmutable $submittedAt,
    ) {}
}
