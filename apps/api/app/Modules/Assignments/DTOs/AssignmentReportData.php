<?php

namespace App\Modules\Assignments\DTOs;

/**
 * The report row as an assignment transition reads it under `FOR UPDATE` (S7-D2). The reporter id only
 * addresses the reporter's notification and own channel; it is never put in a payload.
 */
final readonly class AssignmentReportData
{
    /** @param array{latitude: float, longitude: float}|null $location */
    public function __construct(
        public string $id,
        public string $reporterId,
        public string $status,
        public ?string $severity,
        public ?array $location,
    ) {}
}
