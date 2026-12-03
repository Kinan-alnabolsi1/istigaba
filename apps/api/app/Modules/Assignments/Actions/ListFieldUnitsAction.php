<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\FieldUnitData;
use App\Modules\Assignments\Queries\FieldUnitQuery;

/** listFieldUnits (FR-021, FR-026): Dispatcher and System Administrator with `field_unit.view`. */
final class ListFieldUnitsAction
{
    public function __construct(private readonly FieldUnitQuery $units) {}

    /** @return list<FieldUnitData> */
    public function handle(?string $availability, ?string $unitType): array
    {
        return $this->units->list($availability, $unitType);
    }
}
