<?php

namespace App\Modules\Assignments\DTOs;

/** Contract `UnitRef`: unit identity only. */
final readonly class UnitRefData
{
    public function __construct(
        public int $id,
        public string $name,
        public string $unitType,
    ) {}
}
