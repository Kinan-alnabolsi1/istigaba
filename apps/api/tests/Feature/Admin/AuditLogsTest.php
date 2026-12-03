<?php

use App\Modules\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Route as RoutingRoute;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

/*
| FR-035 listAuditLogs (docs/plans/S2.md B4): read-only, newest first, filters. Invalid query values are
| 400 malformed_request (the operation documents no 422).
*/

uses(RefreshDatabase::class);

beforeEach(fn () => seedIdentity());

/** @param array<string, mixed> $row */
function auditRow(array $row): int
{
    return (int) DB::table('audit_logs')->insertGetId(array_merge([
        'actor_id' => null, 'action' => 'setting.update', 'entity_type' => 'system_setting', 'entity_id' => 'k',
        'old_value' => null, 'new_value' => null, 'reason' => null, 'ip_address' => null, 'created_at' => now(),
    ], $row));
}

it('FR-035 lists audit rows newest first, paginated, with actor as a StaffRef', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR, ['full_name' => 'Nader Qasem']);
    auditRow(['action' => 'user.create', 'entity_type' => 'user', 'entity_id' => 'u-1', 'actor_id' => $admin->id,
        'new_value' => json_encode(['role' => 'Dispatcher']), 'ip_address' => '10.20.4.17', 'created_at' => '2026-11-16 20:00:00+00']);
    auditRow(['action' => 'auth.lockout', 'entity_type' => 'login_identifier', 'entity_id' => null, 'created_at' => '2026-11-16 21:00:00+00']);
    auditRow(['action' => 'report_type.update', 'entity_type' => 'report_type', 'entity_id' => '3', 'actor_id' => $admin->id,
        'old_value' => json_encode(['name' => 'a']), 'new_value' => json_encode(['name' => 'b']), 'created_at' => '2026-11-16 22:00:00+00']);

    $page = $this->getJson('/api/v1/admin/audit-logs?per_page=2', bearer($admin))->assertOk()->assertMatchesContract()->json();

    expect($page['meta'])->toBe(['page' => 1, 'per_page' => 2, 'total' => 3])
        ->and(array_column($page['data'], 'action'))->toBe(['report_type.update', 'auth.lockout'])
        ->and($page['data'][0]['actor'])->toBe(['id' => $admin->id, 'full_name' => 'Nader Qasem'])
        ->and($page['data'][0]['old_value'])->toBe(['name' => 'a'])
        ->and($page['data'][1]['actor'])->toBeNull()
        ->and($page['data'][0]['created_at'])->toBe('2026-11-16T22:00:00Z');

    $last = $this->getJson('/api/v1/admin/audit-logs?per_page=2&page=2', bearer($admin))->assertOk()->assertMatchesContract()->json('data');
    expect($last[0]['ip_address'])->toBe('10.20.4.17')->and($last[0]['entity_id'])->toBe('u-1');
})->group('FR-035', 'NFR-010');

it('FR-035 filters by actor, action, entity type and entity id', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $other = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $a = auditRow(['actor_id' => $admin->id, 'action' => 'user.disable', 'entity_type' => 'user', 'entity_id' => 'u-1']);
    $b = auditRow(['actor_id' => $other->id, 'action' => 'user.disable', 'entity_type' => 'user', 'entity_id' => 'u-2']);
    $c = auditRow(['actor_id' => $admin->id, 'action' => 'setting.update', 'entity_type' => 'system_setting', 'entity_id' => 'k']);

    $ids = fn (string $query) => array_column($this->getJson("/api/v1/admin/audit-logs?{$query}", bearer($admin))->assertOk()->json('data'), 'id');

    expect($ids("actor_id={$admin->id}"))->toEqualCanonicalizing([$a, $c])
        ->and($ids('action=user.disable'))->toEqualCanonicalizing([$a, $b])
        ->and($ids('entity_type=user&entity_id=u-2'))->toBe([$b])
        ->and($ids("actor_id={$admin->id}&action=user.disable"))->toBe([$a]);
})->group('FR-035');

it('FR-035 from and to are inclusive bounds compared in UTC, offsets included', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $before = auditRow(['created_at' => '2026-11-16 08:59:59+00']);
    $start = auditRow(['created_at' => '2026-11-16 09:00:00+00']);
    $end = auditRow(['created_at' => '2026-11-16 10:00:00+00']);
    $after = auditRow(['created_at' => '2026-11-16 10:00:01+00']);

    $ids = fn (string $from, string $to) => array_column($this->getJson('/api/v1/admin/audit-logs?from='.urlencode($from).'&to='.urlencode($to), bearer($admin))
        ->assertOk()->json('data'), 'id');

    expect($ids('2026-11-16T09:00:00Z', '2026-11-16T10:00:00Z'))->toEqualCanonicalizing([$start, $end])
        // 12:00 at +03:00 is 09:00 UTC.
        ->and($ids('2026-11-16T12:00:00+03:00', '2026-11-16T13:00:00+03:00'))->toEqualCanonicalizing([$start, $end])
        ->and($ids('2026-11-16T09:00:00+00:00', '2026-11-16T10:00:00.000Z'))->toEqualCanonicalizing([$start, $end])
        ->and($ids('2026-11-16T00:00:00Z', '2026-11-16T08:59:59Z'))->toBe([$before])
        ->and($ids('2026-11-16T10:00:01Z', '2026-11-17T00:00:00Z'))->toBe([$after]);
})->group('FR-035');

it('FR-035 a malformed query value is 400 malformed_request', function (string $query) {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->getJson("/api/v1/admin/audit-logs?{$query}", bearer($admin))
        ->assertStatus(400)->assertJson(['code' => 'malformed_request'])->assertMatchesContract();
})->with([
    'from after to' => ['from=2026-11-17T00:00:00Z&to=2026-11-16T00:00:00Z'],
    'not a date-time' => ['from=yesterday'],
    'date without time' => ['to=2026-11-16'],
    'actor_id not a uuid' => ['actor_id=42'],
    'per_page above 100' => ['per_page=101'],
    'page zero' => ['page=0'],
])->group('FR-035');

it('FR-035 the audit log is read-only: its path has only GET', function () {
    $methods = [];
    /** @var RoutingRoute $route */
    foreach (Route::getRoutes()->getRoutes() as $route) {
        if (str_starts_with($route->uri(), 'api/v1/admin/audit-logs')) {
            array_push($methods, ...$route->methods());
        }
    }

    expect(array_values(array_unique($methods)))->toEqualCanonicalizing(['GET', 'HEAD']);
})->group('FR-035', 'H4');

it('NFR-007 reading the audit log needs System Administrator with audit.view', function () {
    $this->getJson('/api/v1/admin/audit-logs', bearer(userWithRole(Role::DISPATCHER)))->assertForbidden()->assertMatchesContract();

    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    DB::table('role_permissions')
        ->where('role_id', roleIdOf(Role::SYSTEM_ADMINISTRATOR))
        ->where('permission_id', DB::table('permissions')->where('code', 'audit.view')->value('id'))
        ->delete();
    $this->getJson('/api/v1/admin/audit-logs', bearer($admin))->assertForbidden();
})->group('NFR-007', 'FR-035');
