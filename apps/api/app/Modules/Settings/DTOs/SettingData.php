<?php

namespace App\Modules\Settings\DTOs;

use Carbon\CarbonImmutable;

/** Contract `Setting` (FR-036). `updatedBy` is a StaffRef: the administrator who last changed the value. */
final readonly class SettingData
{
    /** @param array{id: string, full_name: string}|null $updatedBy */
    public function __construct(
        public string $key,
        public string $value,
        public ?string $description,
        public ?array $updatedBy,
        public CarbonImmutable $updatedAt,
    ) {}
}
