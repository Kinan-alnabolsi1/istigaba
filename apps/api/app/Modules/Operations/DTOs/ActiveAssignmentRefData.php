<?php

namespace App\Modules\Operations\DTOs;

/** Contract `AssignmentRef` on the operations report (S7-D16): the non-cancelled assignment, unit data only. */
final readonly class ActiveAssignmentRefData
{
    public function __construct(
        public string $id,
        public int $fieldUnitId,
        public string $fieldUnitName,
        public string $fieldUnitType,
        public string $missionStatus,
    ) {}
}
