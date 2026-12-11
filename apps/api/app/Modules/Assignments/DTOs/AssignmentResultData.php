<?php

namespace App\Modules\Assignments\DTOs;

/** Contract `AssignmentResult`: the new assignment, the one it replaced (reassignment) and the report status. */
final readonly class AssignmentResultData
{
    public function __construct(
        public AssignmentData $assignment,
        public ?AssignmentData $cancelledAssignment,
        public string $reportStatus,
    ) {}
}
