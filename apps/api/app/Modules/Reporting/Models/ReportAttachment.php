<?php

namespace App\Modules\Reporting\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;

/**
 * @property string $id
 * @property string $report_id
 * @property string $file_url
 * @property string $file_type
 * @property string|null $mime_type
 * @property int|null $size_bytes
 * @property CarbonImmutable $uploaded_at
 */
final class ReportAttachment extends Model
{
    public $timestamps = false;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['id', 'report_id', 'file_url', 'file_type', 'mime_type', 'size_bytes', 'uploaded_at'];

    protected function casts(): array
    {
        return ['size_bytes' => 'integer', 'uploaded_at' => 'immutable_datetime'];
    }
}
