<?php

namespace App\Modules\Operations\DTOs;

/**
 * The editable state of one report, read under `FOR UPDATE` inside a transition (S6). Carries the reporter
 * id only so the Action can address the reporter's notification; it is never put in a payload.
 */
final readonly class LockedReportData
{
    /** @param array{latitude: float, longitude: float}|null $location */
    public function __construct(
        public string $id,
        public string $reporterId,
        public int $reportTypeId,
        public string $reportTypeName,
        public string $status,
        public ?string $severity,
        public ?string $priorityScore,
        public ?string $description,
        public ?array $location,
        public ?string $locationText,
        public ?string $administrativeArea,
    ) {}
}
