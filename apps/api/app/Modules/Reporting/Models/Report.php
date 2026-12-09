<?php

namespace App\Modules\Reporting\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasVersion4Uuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use MatanYadaev\EloquentSpatial\Objects\Point;
use MatanYadaev\EloquentSpatial\Traits\HasSpatial;

/**
 * @property string $id
 * @property string $reporter_id
 * @property int $report_type_id
 * @property string $source
 * @property bool $is_anonymous
 * @property string|null $description
 * @property Point|null $location
 * @property string|null $location_text
 * @property string|null $severity
 * @property string|null $priority_score
 * @property string $current_status
 * @property string|null $administrative_area
 * @property string|null $close_reason
 * @property CarbonImmutable|null $closed_at
 * @property CarbonImmutable $created_at
 * @property CarbonImmutable|null $updated_at
 * @property-read ReportType $type
 */
final class Report extends Model
{
    use HasSpatial;
    use HasVersion4Uuids;

    protected $fillable = ['reporter_id', 'report_type_id', 'source', 'is_anonymous', 'description', 'location', 'location_text', 'severity', 'priority_score', 'current_status'];

    protected function casts(): array
    {
        return [
            'is_anonymous' => 'boolean',
            'location' => Point::class,
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
            'closed_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<ReportType, $this> */
    public function type(): BelongsTo
    {
        return $this->belongsTo(ReportType::class, 'report_type_id');
    }

    /** @return HasMany<ReportTimeline, $this> */
    public function timeline(): HasMany
    {
        return $this->hasMany(ReportTimeline::class)->orderBy('changed_at')->orderBy('id');
    }

    /** @return HasMany<ReportAttachment, $this> */
    public function attachments(): HasMany
    {
        return $this->hasMany(ReportAttachment::class)->orderBy('uploaded_at')->orderBy('id');
    }
}
