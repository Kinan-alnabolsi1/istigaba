<?php

namespace App\Modules\Reporting\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;

/**
 * @property int $id
 * @property string $report_id
 * @property string $status
 * @property CarbonImmutable $changed_at
 */
final class ReportTimeline extends Model
{
    public $timestamps = false;

    protected $table = 'report_timeline';

    protected $fillable = ['report_id', 'status', 'changed_at'];

    protected function casts(): array
    {
        return ['changed_at' => 'immutable_datetime'];
    }
}
