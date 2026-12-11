<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\FieldUnitData;
use App\Modules\Assignments\Events\FieldUnitUpdated;
use App\Modules\Assignments\Models\FieldUnit;
use App\Modules\Assignments\Queries\FieldUnitQuery;
use App\Modules\Audit\Actions\RecordAuditEntryAction;
use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\Enums\AuditAction;
use Illuminate\Support\Facades\DB;
use MatanYadaev\EloquentSpatial\Enums\Srid;
use MatanYadaev\EloquentSpatial\Objects\Point;

/**
 * createFieldUnit (D-37): name and type normalized by the request; availability defaults to `available`; a
 * location sets `location_updated_at`. Audited as `field_unit.create` (coordinates recorded only as
 * `has_location`). The `field_unit.updated` broadcast arrives with the realtime foundation in S6 (Q14).
 */
final class CreateFieldUnitAction
{
    public function __construct(private readonly RecordAuditEntryAction $audit) {}

    /** @param array{latitude: float, longitude: float}|null $location */
    public function handle(string $name, string $unitType, ?string $availability, ?array $location, string $actorId, ?string $ip): FieldUnitData
    {
        return DB::transaction(function () use ($name, $unitType, $availability, $location, $actorId, $ip): FieldUnitData {
            $unit = FieldUnit::query()->create([
                'name' => $name,
                'unit_type' => $unitType,
                'availability' => $availability ?? 'available',
                'location' => $location === null ? null : new Point($location['latitude'], $location['longitude'], Srid::WGS84),
                'location_updated_at' => $location === null ? null : now(),
            ]);

            $this->audit->handle(new AuditEntryData(
                action: AuditAction::FieldUnitCreate,
                entityType: 'field_unit',
                entityId: (string) $unit->id,
                actorId: $actorId,
                newValue: [
                    'name' => $unit->name,
                    'unit_type' => $unit->unit_type,
                    'availability' => $unit->availability,
                    'has_location' => $location !== null,
                ],
                ipAddress: $ip,
            ));

            $data = FieldUnitQuery::toData($unit->refresh());
            event(new FieldUnitUpdated($data)); // REALTIME §3.6, S7-D11

            return $data;
        });
    }
}
