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
 * updateFieldUnit (D-37): name, type, availability or location. A new location sets
 * `location_updated_at`. Audited as `field_unit.update` with the changed fields old and new; a location
 * change is recorded as `location_changed` without coordinates. Broadcast as `field_unit.updated` (S7-D11).
 */
final class UpdateFieldUnitAction
{
    public function __construct(private readonly RecordAuditEntryAction $audit) {}

    /**
     * @param  array{name?: string, unit_type?: string, availability?: string}  $changes
     * @param  array{latitude: float, longitude: float}|null  $location  null = not sent
     */
    public function handle(int $id, array $changes, ?array $location, string $actorId, ?string $ip): FieldUnitData
    {
        return DB::transaction(function () use ($id, $changes, $location, $actorId, $ip): FieldUnitData {
            $unit = FieldUnit::query()->whereKey($id)->lockForUpdate()->firstOrFail();

            $old = [];
            $new = [];
            foreach ($changes as $field => $value) {
                if ($unit->{$field} !== $value) {
                    $old[$field] = $unit->{$field};
                    $new[$field] = $value;
                }
            }
            $unit->fill($changes);
            if ($location !== null) {
                $unit->location = new Point($location['latitude'], $location['longitude'], Srid::WGS84);
                $unit->location_updated_at = now()->toImmutable();
                $new['location_changed'] = true;
            }
            $unit->save();

            $this->audit->handle(new AuditEntryData(
                action: AuditAction::FieldUnitUpdate,
                entityType: 'field_unit',
                entityId: (string) $unit->id,
                actorId: $actorId,
                oldValue: $old === [] ? null : $old,
                newValue: $new === [] ? null : $new,
                ipAddress: $ip,
            ));

            $data = FieldUnitQuery::toData($unit->refresh());
            event(new FieldUnitUpdated($data)); // REALTIME §3.6, S7-D11

            return $data;
        });
    }
}
