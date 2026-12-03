<?php

use App\Modules\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/*
| FR-034 listUsers / getUser (docs/plans/S2.md A2). Invalid query values are 400 malformed_request:
| these operations document 400 ("malformed query string") and no 422.
*/

uses(RefreshDatabase::class);

beforeEach(fn () => seedIdentity());

it('FR-034 lists users with role and unit, paginated, oldest first', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR, ['created_at' => now()->subDays(3)]);
    $unit = newFieldUnit('Bab Touma Police 4');
    userWithRole(Role::FIELD_UNIT_REPRESENTATIVE, ['field_unit_id' => $unit, 'created_at' => now()->subDays(2)]);
    userWithRole(Role::CITIZEN, ['created_at' => now()->subDay()]);

    $page = $this->getJson('/api/v1/admin/users?per_page=2', bearer($admin))
        ->assertOk()
        ->assertMatchesContract()
        ->json();

    expect($page['meta'])->toBe(['page' => 1, 'per_page' => 2, 'total' => 3])
        ->and($page['data'][0]['id'])->toBe($admin->id)
        ->and($page['data'][0]['role']['name'])->toBe(Role::SYSTEM_ADMINISTRATOR)
        ->and($page['data'][1]['field_unit'])->toBe(['id' => $unit, 'name' => 'Bab Touma Police 4', 'unit_type' => 'شرطة']);

    $second = $this->getJson('/api/v1/admin/users?per_page=2&page=2', bearer($admin))->assertOk()->json();
    expect($second['data'])->toHaveCount(1)->and($second['meta']['page'])->toBe(2);
})->group('FR-034');

it('FR-034 filters by role_id and is_active', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $active = userWithRole(Role::DISPATCHER);
    $inactive = userWithRole(Role::DISPATCHER, ['is_active' => false]);
    userWithRole(Role::CITIZEN);

    $dispatcherId = roleIdOf(Role::DISPATCHER);
    $all = $this->getJson("/api/v1/admin/users?role_id={$dispatcherId}", bearer($admin))->assertOk()->json('data');
    $on = $this->getJson("/api/v1/admin/users?role_id={$dispatcherId}&is_active=true", bearer($admin))->assertOk()->json('data');
    $off = $this->getJson('/api/v1/admin/users?is_active=false', bearer($admin))->assertOk()->json('data');

    expect(array_column($all, 'id'))->toEqualCanonicalizing([$active->id, $inactive->id])
        ->and(array_column($on, 'id'))->toBe([$active->id])
        ->and(array_column($off, 'id'))->toBe([$inactive->id]);
})->group('FR-034');

it('FR-034 search matches name, email or phone, case-insensitively, including Arabic names', function (string $term) {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR, ['full_name' => 'Admin', 'email' => 'root@example.com', 'phone' => '+963911000001']);
    $target = userWithRole(Role::CITIZEN, ['full_name' => 'سارة أحمد', 'email' => 'Sara.Ahmad@example.com', 'phone' => '+963933123456']);
    userWithRole(Role::CITIZEN, ['full_name' => 'Hiba Nasser', 'email' => 'hiba@example.com', 'phone' => '+963944000126']);

    $data = $this->getJson('/api/v1/admin/users?search='.urlencode($term), bearer($admin))->assertOk()->json('data');

    expect(array_column($data, 'id'))->toBe([$target->id]);
})->with([
    'arabic name part' => ['سارة'],
    'email, other case' => ['SARA.AHMAD'],
    'phone digits' => ['933123'],
])->group('FR-034');

it('FR-034 search treats % and _ literally', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR, ['full_name' => 'Admin', 'email' => 'root@example.com']);
    $target = userWithRole(Role::CITIZEN, ['full_name' => 'Under_score', 'email' => 'u@example.com']);
    userWithRole(Role::CITIZEN, ['full_name' => 'Underxscore', 'email' => 'x@example.com']);

    expect(array_column($this->getJson('/api/v1/admin/users?search=r_s', bearer($admin))->json('data'), 'id'))->toBe([$target->id])
        ->and($this->getJson('/api/v1/admin/users?search=%25', bearer($admin))->json('data'))->toBe([]);
})->group('FR-034');

it('FR-034 a malformed query value is 400 malformed_request', function (string $query) {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->getJson("/api/v1/admin/users?{$query}", bearer($admin))
        ->assertStatus(400)
        ->assertJson(['code' => 'malformed_request'])
        ->assertMatchesContract();
})->with([
    'per_page above 100' => ['per_page=101'],
    'per_page zero' => ['per_page=0'],
    'page zero' => ['page=0'],
    'is_active not a boolean' => ['is_active=maybe'],
    'role_id not an integer' => ['role_id=abc'],
])->group('FR-034');

it('FR-034 gets one user; 404 for an unknown or malformed id', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $user = userWithRole(Role::DISPATCHER);

    $this->getJson("/api/v1/admin/users/{$user->id}", bearer($admin))
        ->assertOk()
        ->assertMatchesContract()
        ->assertJsonPath('id', $user->id)
        ->assertJsonPath('role.name', Role::DISPATCHER);

    $this->getJson('/api/v1/admin/users/0b0b0b0b-0000-4000-8000-000000000000', bearer($admin))
        ->assertNotFound()
        ->assertJson(['code' => 'not_found'])
        ->assertMatchesContract();
    $this->getJson('/api/v1/admin/users/not-a-uuid', bearer($admin))->assertNotFound();
})->group('FR-034');

it('FR-034 NFR-007 UserAdmin never contains a password hash, tokens or the precise location', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    DB::table('users')->where('id', $admin->id)->update([
        'location_consent' => true,
        'last_known_location' => DB::raw("ST_GeogFromText('POINT(36.2765 33.5138)')"),
        'location_updated_at' => now(),
    ]);

    $user = $this->getJson("/api/v1/admin/users/{$admin->id}", bearer($admin))->assertOk()->json();

    expect(array_keys($user))->toEqualCanonicalizing([
        'id', 'role', 'field_unit', 'full_name', 'email', 'phone', 'is_active', 'location_consent', 'created_at', 'updated_at',
    ])->and(json_encode($user))->not->toContain('argon2')->not->toContain('36.2765');
})->group('FR-034', 'NFR-007', 'H6');

it('NFR-007 a Dispatcher, and an Administrator whose role lost user.manage, get 403', function () {
    $dispatcher = userWithRole(Role::DISPATCHER);
    $this->getJson('/api/v1/admin/users', bearer($dispatcher))->assertForbidden()->assertMatchesContract();

    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    DB::table('role_permissions')
        ->where('role_id', roleIdOf(Role::SYSTEM_ADMINISTRATOR))
        ->where('permission_id', DB::table('permissions')->where('code', 'user.manage')->value('id'))
        ->delete();

    $this->getJson('/api/v1/admin/users', bearer($admin))->assertForbidden();
    $this->getJson("/api/v1/admin/users/{$admin->id}", bearer($admin))->assertForbidden();
})->group('NFR-007', 'FR-034');
