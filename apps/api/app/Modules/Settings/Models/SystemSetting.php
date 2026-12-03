<?php

namespace App\Modules\Settings\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * DBML `system_settings` (FR-036): key/value text, keyed by `key`, only `updated_at`.
 *
 * @property string $key
 * @property string $value
 * @property string|null $description
 * @property string|null $updated_by
 */
final class SystemSetting extends Model
{
    public const CREATED_AT = null;

    public $incrementing = false;

    protected $table = 'system_settings';

    protected $primaryKey = 'key';

    protected $keyType = 'string';

    protected $fillable = ['key', 'value', 'description', 'updated_by'];

    protected function casts(): array
    {
        return ['updated_at' => 'immutable_datetime'];
    }
}
