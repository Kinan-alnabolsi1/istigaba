<?php

namespace App\Modules\Audit\Models;

use App\Support\Database\AppendOnlyBuilder;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Attributes\UseEloquentBuilder;
use Illuminate\Database\Eloquent\Model;
use LogicException;

/**
 * Append-only audit row (DBML `audit_logs`, H4, NFR-010). Written only through
 * RecordAuditEntryAction. Updating or deleting a row, one at a time or in bulk, throws (model level only:
 * docs/plans/S2.md §11 accepted risk).
 *
 * @property int $id
 * @property string|null $actor_id
 * @property string $action
 * @property string $entity_type
 * @property string|null $entity_id
 * @property array<string, mixed>|null $old_value
 * @property array<string, mixed>|null $new_value
 * @property string|null $reason
 * @property string|null $ip_address
 * @property CarbonImmutable|null $created_at
 */
#[UseEloquentBuilder(AppendOnlyBuilder::class)]
final class AuditLog extends Model
{
    public const UPDATED_AT = null;

    protected $table = 'audit_logs';

    protected $fillable = ['actor_id', 'action', 'entity_type', 'entity_id', 'old_value', 'new_value', 'reason', 'ip_address'];

    protected static function booted(): void
    {
        self::updating(fn () => throw new LogicException('Audit rows are append-only: update is not allowed (H4).'));
        self::deleting(fn () => throw new LogicException('Audit rows are append-only: delete is not allowed (H4).'));
    }

    protected function casts(): array
    {
        return [
            'old_value' => 'array',
            'new_value' => 'array',
            'created_at' => 'immutable_datetime',
        ];
    }
}
