<?php

namespace App\Modules\Identity\Queries;

use App\Modules\Identity\DTOs\AdminUserData;
use App\Modules\Identity\DTOs\UserListFilterData;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;

/** `UserAdmin` projections for listUsers / getUser (FR-034): role and unit joined, nothing sensitive selected. */
final class AdminUserQuery
{
    public function find(string $userId): ?AdminUserData
    {
        $row = $this->base()->where('users.id', $userId)->first();

        return $row === null ? null : self::map($row);
    }

    /** @return LengthAwarePaginator<int, AdminUserData> */
    public function paginate(UserListFilterData $filter): LengthAwarePaginator
    {
        $query = $this->base()
            ->when($filter->roleId !== null, fn (Builder $q) => $q->where('users.role_id', $filter->roleId))
            ->when($filter->isActive !== null, fn (Builder $q) => $q->where('users.is_active', $filter->isActive))
            ->when($filter->search !== null && $filter->search !== '', function (Builder $q) use ($filter): void {
                $like = '%'.self::escapeLike((string) $filter->search).'%';
                $q->where(fn (Builder $w) => $w
                    ->where('users.full_name', 'ilike', $like)
                    ->orWhere('users.email', 'ilike', $like)
                    ->orWhere('users.phone', 'ilike', $like));
            })
            ->orderBy('users.created_at')
            ->orderBy('users.id');

        /** @var LengthAwarePaginator<int, object> $page */
        $page = $query->paginate($filter->perPage, ['*'], 'page', $filter->page);

        return $page->through(fn (object $row): AdminUserData => self::map($row));
    }

    private function base(): Builder
    {
        return DB::table('users')
            ->join('roles', 'roles.id', '=', 'users.role_id')
            ->leftJoin('field_units', 'field_units.id', '=', 'users.field_unit_id')
            ->select([
                'users.id', 'users.role_id', 'users.full_name', 'users.email', 'users.phone', 'users.is_active',
                'users.location_consent', 'users.created_at', 'users.updated_at', 'roles.name as role_name',
                'field_units.id as unit_id', 'field_units.name as unit_name', 'field_units.unit_type as unit_type',
            ]);
    }

    /** `%`, `_` and `\` match literally (PostgreSQL's default LIKE escape is the backslash). */
    private static function escapeLike(string $term): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $term);
    }

    private static function map(object $row): AdminUserData
    {
        return new AdminUserData(
            id: (string) $row->id,
            roleId: (int) $row->role_id,
            roleName: (string) $row->role_name,
            fieldUnit: $row->unit_id === null ? null : [
                'id' => (int) $row->unit_id,
                'name' => (string) $row->unit_name,
                'unit_type' => (string) $row->unit_type,
            ],
            fullName: (string) $row->full_name,
            email: (string) $row->email,
            phone: $row->phone === null ? null : (string) $row->phone,
            isActive: (bool) $row->is_active,
            locationConsent: (bool) $row->location_consent,
            createdAt: CarbonImmutable::parse((string) $row->created_at),
            updatedAt: $row->updated_at === null ? null : CarbonImmutable::parse((string) $row->updated_at),
        );
    }
}
