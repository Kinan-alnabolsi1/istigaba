<?php

namespace App\Modules\Audit\Queries;

use Illuminate\Support\Facades\DB;

/** Role name of an audit actor, read from `users` and `roles` without using Identity code (module boundary). */
final class ActorRoleQuery
{
    /** The seeded Citizen role name (Database\Seeders\IdentitySeeder::ROLES). */
    public const CITIZEN = 'Citizen';

    public function roleOf(string $userId): ?string
    {
        $name = DB::table('users')
            ->join('roles', 'roles.id', '=', 'users.role_id')
            ->where('users.id', $userId)
            ->value('roles.name');

        return is_string($name) ? $name : null;
    }
}
