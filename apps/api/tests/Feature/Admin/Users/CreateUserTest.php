<?php

use App\Modules\Audit\Models\AuditLog;
use App\Modules\Identity\Models\Role;
use App\Modules\Identity\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/* FR-034 / FR-004 createUser (docs/plans/S2.md A3). */

uses(RefreshDatabase::class);

beforeEach(fn () => seedIdentity());

/** @param array<string, mixed> $overrides @return array<string, mixed> */
function newUserBody(array $overrides = []): array
{
    return array_merge([
        'role_id' => roleIdOf(Role::DISPATCHER),
        'full_name' => 'Yazan Maarouf',
        'email' => 'yazan@example.com',
        'phone' => '+963911000063',
        'password' => 'initial-pass',
    ], $overrides);
}

it('FR-034 FR-004 creates an account of each role (201, UserAdmin)', function (string $role) {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $unit = $role === Role::FIELD_UNIT_REPRESENTATIVE ? newFieldUnit('Sarouja Police 2') : null;

    $user = $this->postJson('/api/v1/admin/users', newUserBody([
        'role_id' => roleIdOf($role),
        'field_unit_id' => $unit,
    ]), bearer($admin))
        ->assertCreated()
        ->assertMatchesContract()
        ->json();

    expect($user['role']['name'])->toBe($role)
        ->and($user['is_active'])->toBeTrue()
        ->and($user['location_consent'])->toBeFalse()
        ->and($user['field_unit']['id'] ?? null)->toBe($unit);
})->with(Role::ALL)->group('FR-034', 'FR-004');

it('FR-034 a field unit is required for a Field Unit Representative and refused for other roles', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $unit = newFieldUnit();

    $this->postJson('/api/v1/admin/users', newUserBody(['role_id' => roleIdOf(Role::FIELD_UNIT_REPRESENTATIVE)]), bearer($admin))
        ->assertUnprocessable()->assertJsonValidationErrors(['field_unit_id'])->assertMatchesContract();
    $this->postJson('/api/v1/admin/users', newUserBody(['role_id' => roleIdOf(Role::DISPATCHER), 'field_unit_id' => $unit]), bearer($admin))
        ->assertUnprocessable()->assertJsonValidationErrors(['field_unit_id']);

    expect(User::query()->count())->toBe(1);
})->group('FR-034');

it('FR-034 an unknown role_id or field_unit_id is 422', function (string $field) {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $body = $field === 'role_id'
        ? newUserBody(['role_id' => 999])
        : newUserBody(['role_id' => roleIdOf(Role::FIELD_UNIT_REPRESENTATIVE), 'field_unit_id' => 999]);

    $this->postJson('/api/v1/admin/users', $body, bearer($admin))->assertUnprocessable()->assertJsonValidationErrors([$field]);
})->with(['role_id', 'field_unit_id'])->group('FR-034');

it('FR-034 rejects unknown body fields', function (string $field, mixed $value) {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->postJson('/api/v1/admin/users', newUserBody([$field => $value]), bearer($admin))
        ->assertUnprocessable()->assertJsonValidationErrors([$field]);
})->with([
    'is_active' => ['is_active', false],
    'password_hash' => ['password_hash', 'x'],
])->group('FR-034');

it('FR-034 stores the email lower-case and rejects a case-only duplicate with 409 email_taken', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->postJson('/api/v1/admin/users', newUserBody(['email' => 'A.Person@Example.com']), bearer($admin))
        ->assertCreated()->assertJsonPath('email', 'a.person@example.com');

    $this->postJson('/api/v1/admin/users', newUserBody(['email' => 'a.person@example.com', 'phone' => '+963911000099']), bearer($admin))
        ->assertStatus(409)->assertJson(['code' => 'email_taken'])->assertMatchesContract();
})->group('FR-034');

it('FR-034 rejects a duplicate phone with 409 phone_taken', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR, ['phone' => '+963911000001']);

    $this->postJson('/api/v1/admin/users', newUserBody(['phone' => '+963911000001']), bearer($admin))
        ->assertStatus(409)->assertJson(['code' => 'phone_taken']);
})->group('FR-034');

it('FR-034 a unique violation raised by the database (lost race) is still 409 email_taken', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    // Insert the clashing row after the pre-check, just before the insert.
    User::creating(function (User $user): void {
        if ($user->email === 'race@example.com' && ! DB::table('users')->where('email', 'race@example.com')->exists()) {
            DB::table('users')->insert([
                'role_id' => roleIdOf(Role::CITIZEN), 'full_name' => 'Other', 'email' => 'race@example.com',
                'password_hash' => 'x', 'is_active' => true, 'location_consent' => false,
            ]);
        }
    });

    $this->postJson('/api/v1/admin/users', newUserBody(['email' => 'race@example.com']), bearer($admin))
        ->assertStatus(409)->assertJson(['code' => 'email_taken']);

    expect(AuditLog::query()->where('action', 'user.create')->count())->toBe(0);
})->group('FR-034');

it('D-06 the password is length-only: 8 simple characters pass, 7 and 129 are 422', function (string $password, int $status) {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->postJson('/api/v1/admin/users', newUserBody(['password' => $password]), bearer($admin))->assertStatus($status);
})->with([
    'eight lower-case letters' => ['abcdefgh', 201],
    'seven' => ['abcdefg', 422],
    '128' => [str_repeat('a', 128), 201],
    '129' => [str_repeat('a', 129), 422],
])->group('D-06', 'NFR-006', 'FR-034');

it('NFR-006 the initial password is stored Argon2id, as typed, and the new user can log in with it', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $id = $this->postJson('/api/v1/admin/users', newUserBody(['password' => '  initial pass  ']), bearer($admin))
        ->assertCreated()->json('id');

    expect((string) DB::table('users')->where('id', $id)->value('password_hash'))->toStartWith('$argon2id$');
    $this->postJson('/api/v1/auth/login', ['email' => 'yazan@example.com', 'password' => '  initial pass  '])->assertOk();
    $this->postJson('/api/v1/auth/login', ['email' => 'yazan@example.com', 'password' => 'initial pass'])->assertUnauthorized();
})->group('NFR-006', 'D-07', 'FR-034');

it('NFR-010 writes one user.create audit row without email, phone or password values', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $unit = newFieldUnit();

    $id = $this->postJson('/api/v1/admin/users', newUserBody([
        'role_id' => roleIdOf(Role::FIELD_UNIT_REPRESENTATIVE),
        'field_unit_id' => $unit,
    ]), bearer($admin))->assertCreated()->json('id');

    $rows = AuditLog::query()->where('action', 'user.create')->get();
    expect($rows)->toHaveCount(1);
    $row = $rows->first();
    expect($row->actor_id)->toBe($admin->id)
        ->and($row->entity_type)->toBe('user')
        ->and($row->entity_id)->toBe($id)
        ->and($row->old_value)->toBeNull()
        ->and($row->new_value)->toEqual(['role' => Role::FIELD_UNIT_REPRESENTATIVE, 'field_unit_id' => $unit, 'is_active' => true]); // jsonb reorders keys

    $text = json_encode($row->toArray(), JSON_UNESCAPED_UNICODE);
    expect($text)->not->toContain('yazan@example.com')->not->toContain('963911000063')->not->toContain('initial-pass');
})->group('NFR-010', 'H6', 'FR-034');

it('NFR-010 a 422 or 409 writes no audit row', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR, ['email' => 'taken@example.com']);

    $this->postJson('/api/v1/admin/users', newUserBody(['password' => 'short']), bearer($admin))->assertUnprocessable();
    $this->postJson('/api/v1/admin/users', newUserBody(['email' => 'taken@example.com']), bearer($admin))->assertStatus(409);

    expect(AuditLog::query()->count())->toBe(0);
})->group('NFR-010', 'FR-034');
