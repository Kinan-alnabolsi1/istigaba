<?php

namespace App\Modules\Notifications\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasVersion4Uuids;
use Illuminate\Database\Eloquent\Model;

/**
 * DBML `notifications` (FR-011, FR-038, D-32: in-app and WebSocket only). No `updated_at` column.
 *
 * @property string $id
 * @property string $user_id
 * @property string $type
 * @property string|null $report_id
 * @property string|null $alert_id
 * @property string $title
 * @property string|null $body
 * @property bool $is_read
 * @property CarbonImmutable $created_at
 */
final class Notification extends Model
{
    use HasVersion4Uuids;

    public const UPDATED_AT = null;

    protected $fillable = ['user_id', 'type', 'report_id', 'alert_id', 'title', 'body', 'is_read'];

    protected function casts(): array
    {
        return [
            'is_read' => 'boolean',
            'created_at' => 'immutable_datetime',
        ];
    }
}
