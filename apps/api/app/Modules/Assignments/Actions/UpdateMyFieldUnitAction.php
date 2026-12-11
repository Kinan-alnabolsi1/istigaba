<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\FieldUnitData;
use App\Modules\Assignments\Events\FieldUnitUpdated;
use App\Modules\Assignments\Models\FieldUnit;
use App\Modules\Assignments\Queries\FieldUnitQuery;
use Illuminate\Support\Facades\DB;
use MatanYadaev\EloquentSpatial\Enums\Srid;
use MatanYadaev\EloquentSpatial\Objects\Point;

/**
 * FR-021 `updateMyFieldUnit` (S7-D10): the representative sets the own unit's availability and/or location.
 * Nothing changes availability automatically (D-21). Not audited (operational telemetry); `field_unit.updated`
 * reaches the operations map after commit.
 */
final readonly class UpdateMyFieldUnitAction
{
    public function __construct(private ResolveCallerFieldUnitAction $unit) {}

    /** @param array{latitude: float, longitude: float}|null $location null = not sent */
    public function handle(string $userId, ?string $availability, ?array $location): FieldUnitData
    {
        $unitId = $this->unit->handle($userId);

        return DB::transaction(function () use ($unitId, $availability, $location): FieldUnitData {
            $unit = FieldUnit::query()->whereKey($unitId)->lockForUpdate()->firstOrFail();
            if ($availability !== null) {
                $unit->availability = $availability;
            }
            if ($location !== null) {
                $unit->location = new Point($location['latitude'], $location['longitude'], Srid::WGS84);
                $unit->location_updated_at = now()->toImmutable();
            }
            $unit->save();
            $data = FieldUnitQuery::toData($unit->refresh());
            event(new FieldUnitUpdated($data));

            return $data;
        });
    }
}
