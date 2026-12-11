<?php

namespace App\Modules\Assignments\DTOs;

/** `listFieldAssignments` filters (S7-G3). The unit comes from the caller, never from the query string. */
final readonly class FieldAssignmentFilterData
{
    public function __construct(
        public ?string $missionStatus,
        public ?bool $active,
        public ?string $reportId,
        public int $page,
        public int $perPage,
    ) {}
}
