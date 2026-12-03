<?php

namespace App\Modules\Assignments\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;
use MatanYadaev\EloquentSpatial\Objects\Point;
use MatanYadaev\EloquentSpatial\Traits\HasSpatial;

/**
 * DBML `field_units` (FR-021, D-37). No timestamps and no delete path (users and assignments reference
 * units). `location` is the unit's own position, never a citizen's.
 *
 * @property int $id
 * @property string $name
 * @property string $unit_type
 * @property string $availability
 * @property Point|null $location
 * @property CarbonImmutable|null $location_updated_at
 */
final class FieldUnit extends Model
{
    use HasSpatial;

    public $timestamps = false;

    protected $table = 'field_units';

    protected $fillable = ['name', 'unit_type', 'availability', 'location', 'location_updated_at'];

    protected function casts(): array
    {
        return [
            'location' => Point::class,
            'location_updated_at' => 'immutable_datetime',
        ];
    }
}
