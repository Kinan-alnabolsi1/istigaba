<?php

namespace App\Modules\Assignments\Queries;

use App\Modules\Assignments\DTOs\FieldUnitData;
use App\Modules\Assignments\Models\FieldUnit;

/** Field unit reads (FR-021). */
final class FieldUnitQuery
{
    /**
     * In creation order (id). The contract defines no order.
     *
     * @return list<FieldUnitData>
     */
    public function list(?string $availability, ?string $unitType): array
    {
        return FieldUnit::query()
            ->when($availability !== null, fn ($q) => $q->where('availability', $availability))
            ->when($unitType !== null, fn ($q) => $q->where('unit_type', $unitType))
            ->orderBy('id')
            ->get()
            ->map(fn (FieldUnit $unit): FieldUnitData => self::toData($unit))
            ->values()
            ->all();
    }

    public function find(int $id): ?FieldUnitData
    {
        $unit = FieldUnit::query()->find($id);

        return $unit === null ? null : self::toData($unit);
    }

    public static function toData(FieldUnit $unit): FieldUnitData
    {
        return new FieldUnitData(
            id: $unit->id,
            name: $unit->name,
            unitType: $unit->unit_type,
            availability: $unit->availability,
            location: $unit->location === null ? null : [
                'latitude' => $unit->location->latitude,
                'longitude' => $unit->location->longitude,
            ],
            locationUpdatedAt: $unit->location_updated_at,
        );
    }
}
