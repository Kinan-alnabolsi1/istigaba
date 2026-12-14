<?php

namespace App\Modules\Reporting\DTOs;

/**
 * What a confirmed AI draft turns into (FR-017, S8 A6). `description` is the confirmed description (T5);
 * `location` is the device location sent on confirm, the report's only map point (LOC-1).
 */
final readonly class AiBotReportData
{
    /** @param  array{latitude: float, longitude: float}|null  $location */
    public function __construct(
        public string $citizenId,
        public int $reportTypeId,
        public bool $isAnonymous,
        public string $description,
        public ?string $severity,
        public ?array $location,
        public ?string $locationText,
    ) {}
}
