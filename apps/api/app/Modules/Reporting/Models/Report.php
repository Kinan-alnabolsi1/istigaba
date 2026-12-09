<?php

namespace App\Modules\Reporting\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasVersion4Uuids;
use Illuminate\Database\Eloquent\Model;
use MatanYadaev\EloquentSpatial\Objects\Point;
use MatanYadaev\EloquentSpatial\Traits\HasSpatial;

/**
 * @property string $id
 * @property string $source
 * @property string $current_status
 * @property CarbonImmutable $created_at
 */
final class Report extends Model
{
    use HasSpatial;
    use HasVersion4Uuids;

    protected $fillable = ['reporter_id', 'report_type_id', 'source', 'is_anonymous', 'description', 'location', 'location_text', 'current_status'];

    protected function casts(): array
    {
        return ['is_anonymous' => 'boolean', 'location' => Point::class, 'created_at' => 'immutable_datetime'];
    }
}
