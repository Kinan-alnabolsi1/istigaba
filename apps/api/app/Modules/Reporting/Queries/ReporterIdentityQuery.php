<?php

namespace App\Modules\Reporting\Queries;

use App\Modules\Reporting\DTOs\RevealTargetData;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Reads for the identity reveal (FR-037). `identity()` is the only query that returns a reporter's email and
 * phone for an anonymous report; it is called only after the reveal's audit row exists (H1, H4). Users and
 * roles are read as tables, without Identity module code (module boundary).
 */
final class ReporterIdentityQuery
{
    /** The seeded Citizen role name (Database\Seeders\IdentitySeeder). */
    public const CITIZEN = 'Citizen';

    public function target(string $reportId): ?RevealTargetData
    {
        if (! Str::isUuid($reportId)) {
            return null;
        }
        $row = DB::table('reports')->where('id', $reportId)->first(['id', 'is_anonymous', 'reporter_id']);

        return $row === null ? null : new RevealTargetData((string) $row->id, (bool) $row->is_anonymous, (string) $row->reporter_id);
    }

    /** @return array{full_name: string, email: string, phone: string|null}|null */
    public function identity(string $userId): ?array
    {
        $row = DB::table('users')->where('id', $userId)->first(['full_name', 'email', 'phone']);

        return $row === null ? null : [
            'full_name' => (string) $row->full_name,
            'email' => (string) $row->email,
            'phone' => $row->phone === null ? null : (string) $row->phone,
        ];
    }

    public function isCitizen(string $userId): bool
    {
        return DB::table('users')->join('roles', 'roles.id', '=', 'users.role_id')
            ->where('users.id', $userId)->value('roles.name') === self::CITIZEN;
    }
}
