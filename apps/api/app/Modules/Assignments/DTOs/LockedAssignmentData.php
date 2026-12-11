<?php

namespace App\Modules\Assignments\DTOs;

/** One assignment row as a transition reads it (S7-D2, S7-D8). */
final readonly class LockedAssignmentData
{
    public function __construct(
        public string $id,
        public string $reportId,
        public int $fieldUnitId,
        public string $missionStatus,
    ) {}
}
