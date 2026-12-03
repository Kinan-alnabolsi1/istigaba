<?php

namespace App\Modules\Audit\Queries;

use App\Modules\Audit\DTOs\AuditLogData;
use App\Modules\Audit\DTOs\AuditLogFilterData;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;

/** Audit log search (FR-035): newest first, actor name joined from `users`. Read-only. */
final class AuditLogQuery
{
    /** @return LengthAwarePaginator<int, AuditLogData> */
    public function paginate(AuditLogFilterData $filter): LengthAwarePaginator
    {
        $query = DB::table('audit_logs')
            ->leftJoin('users', 'users.id', '=', 'audit_logs.actor_id')
            ->select(['audit_logs.*', 'users.full_name as actor_name'])
            ->when($filter->actorId !== null, fn (Builder $q) => $q->where('audit_logs.actor_id', $filter->actorId))
            ->when($filter->action !== null, fn (Builder $q) => $q->where('audit_logs.action', $filter->action))
            ->when($filter->entityType !== null, fn (Builder $q) => $q->where('audit_logs.entity_type', $filter->entityType))
            ->when($filter->entityId !== null, fn (Builder $q) => $q->where('audit_logs.entity_id', $filter->entityId))
            ->when($filter->from !== null, fn (Builder $q) => $q->where('audit_logs.created_at', '>=', $filter->from?->utc()->format('Y-m-d H:i:s.uP')))
            ->when($filter->to !== null, fn (Builder $q) => $q->where('audit_logs.created_at', '<=', $filter->to?->utc()->format('Y-m-d H:i:s.uP')))
            ->orderByDesc('audit_logs.created_at')
            ->orderByDesc('audit_logs.id');

        /** @var LengthAwarePaginator<int, object> $page */
        $page = $query->paginate($filter->perPage, ['*'], 'page', $filter->page);

        return $page->through(fn (object $row): AuditLogData => self::map($row));
    }

    private static function map(object $row): AuditLogData
    {
        return new AuditLogData(
            id: (int) $row->id,
            actor: $row->actor_id === null ? null : ['id' => (string) $row->actor_id, 'full_name' => (string) $row->actor_name],
            action: (string) $row->action,
            entityType: (string) $row->entity_type,
            entityId: $row->entity_id === null ? null : (string) $row->entity_id,
            oldValue: self::json($row->old_value),
            newValue: self::json($row->new_value),
            reason: $row->reason === null ? null : (string) $row->reason,
            ipAddress: $row->ip_address === null ? null : (string) $row->ip_address,
            createdAt: CarbonImmutable::parse((string) $row->created_at),
        );
    }

    /** @return array<string, mixed>|null */
    private static function json(mixed $value): ?array
    {
        if ($value === null) {
            return null;
        }
        $decoded = json_decode((string) $value, true);

        return is_array($decoded) ? $decoded : null;
    }
}
