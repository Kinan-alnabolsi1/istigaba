<?php

namespace App\Modules\Assignments\DTOs;

use Carbon\CarbonImmutable;

/** Contract `FieldUnit` (FR-021): unit data only, no personal data. */
final readonly class FieldUnitData
{
    /** @param array{latitude: float, longitude: float}|null $location */
    public function __construct(
        public int $id,
        public string $name,
        public string $unitType,
        public string $availability,
        public ?array $location,
        public ?CarbonImmutable $locationUpdatedAt,
    ) {}
}
