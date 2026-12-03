<?php

use App\Modules\Audit\Models\AuditLog;
use App\Modules\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/* FR-034 updateUser (docs/plans/S2.md A4, Q7, Q8). */

uses(RefreshDatabase::class);

beforeEach(fn () => seedIdentity());

function openRefreshTokens(string $userId): int
{
    return DB::table('refresh_tokens')->where('user_id', $userId)->whereNull('revoked_at')->count();
}

it('FR-034 updates name, email (lower-cased) and phone and keeps the sessions', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $user = userWithRole(Role::DISPATCHER, ['email' => 'layla@example.com']);
    tokenPairFor($this, 'layla@example.com');

    $this->patchJson("/api/v1/admin/users/{$user->id}", [
        'full_name' => 'Layla H.',
        'email' => 'Layla.H@Example.com',
        'phone' => null,
    ], bearer($admin))
        ->assertOk()
        ->assertMatchesContract()
        ->assertJsonPath('full_name', 'Layla H.')
        ->assertJsonPath('email', 'layla.h@example.com')
        ->assertJsonPath('phone', null);

    expect(openRefreshTokens($user->id))->toBe(1);
})->group('FR-034');

it('FR-034 an empty body and unknown fields are 422', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $user = userWithRole(Role::DISPATCHER);

    $this->patchJson("/api/v1/admin/users/{$user->id}", [], bearer($admin))->assertUnprocessable()->assertMatchesContract();
    $this->patchJson("/api/v1/admin/users/{$user->id}", ['is_active' => false], bearer($admin))
        ->assertUnprocessable()->assertJsonValidationErrors(['is_active']);
    $this->patchJson("/api/v1/admin/users/{$user->id}", ['password' => 'new-password'], bearer($admin))
        ->assertUnprocessable()->assertJsonValidationErrors(['password']);
})->group('FR-034', 'D-07');

it('FR-034 a role change revokes the refresh tokens', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $user = userWithRole(Role::DISPATCHER, ['email' => 'layla@example.com']);
    $pair = tokenPairFor($this, 'layla@example.com');

    $this->patchJson("/api/v1/admin/users/{$user->id}", ['role_id' => roleIdOf(Role::CITIZEN)], bearer($admin))
        ->assertOk()->assertJsonPath('role.name', Role::CITIZEN);

    expect(openRefreshTokens($user->id))->toBe(0);
    $this->postJson('/api/v1/auth/refresh', ['refresh_token' => $pair['refresh_token']])->assertUnauthorized();
})->group('FR-034', 'NFR-006');

it('FR-034 a field-unit change revokes the refresh tokens', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $user = userWithRole(Role::FIELD_UNIT_REPRESENTATIVE, ['email' => 'khaled@example.com']);
    tokenPairFor($this, 'khaled@example.com');
    $other = newFieldUnit('Mazzeh Fire Unit 3', 'دفاع مدني');

    $this->patchJson("/api/v1/admin/users/{$user->id}", ['field_unit_id' => $other], bearer($admin))
        ->assertOk()->assertJsonPath('field_unit.id', $other);

    expect(openRefreshTokens($user->id))->toBe(0);
})->group('FR-034', 'NFR-006');

it('FR-034 the resulting state must satisfy the field-unit rule', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $rep = userWithRole(Role::FIELD_UNIT_REPRESENTATIVE);
    $dispatcher = userWithRole(Role::DISPATCHER);
    $unit = newFieldUnit();

    // Leaving the FUR role without clearing the unit, or clearing the unit of a FUR: 422.
    $this->patchJson("/api/v1/admin/users/{$rep->id}", ['role_id' => roleIdOf(Role::DISPATCHER)], bearer($admin))
        ->assertUnprocessable()->assertJsonValidationErrors(['field_unit_id']);
    $this->patchJson("/api/v1/admin/users/{$rep->id}", ['field_unit_id' => null], bearer($admin))
        ->assertUnprocessable()->assertJsonValidationErrors(['field_unit_id']);
    // A unit on a non-FUR role, or becoming FUR without a unit: 422.
    $this->patchJson("/api/v1/admin/users/{$dispatcher->id}", ['field_unit_id' => $unit], bearer($admin))
        ->assertUnprocessable()->assertJsonValidationErrors(['field_unit_id']);
    $this->patchJson("/api/v1/admin/users/{$dispatcher->id}", ['role_id' => roleIdOf(Role::FIELD_UNIT_REPRESENTATIVE)], bearer($admin))
        ->assertUnprocessable()->assertJsonValidationErrors(['field_unit_id']);

    // Explicit, valid transitions both ways.
    $this->patchJson("/api/v1/admin/users/{$rep->id}", ['role_id' => roleIdOf(Role::DISPATCHER), 'field_unit_id' => null], bearer($admin))
        ->assertOk()->assertJsonPath('field_unit', null);
    $this->patchJson("/api/v1/admin/users/{$dispatcher->id}", ['role_id' => roleIdOf(Role::FIELD_UNIT_REPRESENTATIVE), 'field_unit_id' => $unit], bearer($admin))
        ->assertOk()->assertJsonPath('field_unit.id', $unit);
})->group('FR-034');

it('FR-034 a duplicate email (any case) or phone is 409', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR, ['email' => 'root@example.com', 'phone' => '+963911000001']);
    $user = userWithRole(Role::DISPATCHER);

    $this->patchJson("/api/v1/admin/users/{$user->id}", ['email' => 'ROOT@example.com'], bearer($admin))
        ->assertStatus(409)->assertJson(['code' => 'email_taken'])->assertMatchesContract();
    $this->patchJson("/api/v1/admin/users/{$user->id}", ['phone' => '+963911000001'], bearer($admin))
        ->assertStatus(409)->assertJson(['code' => 'phone_taken']);
})->group('FR-034');

it('FR-034 changing your own role or field unit is 409 cannot_modify_self; your own name is allowed', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->patchJson("/api/v1/admin/users/{$admin->id}", ['role_id' => roleIdOf(Role::DISPATCHER)], bearer($admin))
        ->assertStatus(409)->assertJson(['code' => 'cannot_modify_self'])->assertMatchesContract();
    $this->patchJson("/api/v1/admin/users/{$admin->id}", ['field_unit_id' => null], bearer($admin))
        ->assertStatus(409)->assertJson(['code' => 'cannot_modify_self']);
    $this->patchJson("/api/v1/admin/users/{$admin->id}", ['full_name' => 'Nader Q.'], bearer($admin))->assertOk();

    expect(DB::table('users')->where('id', $admin->id)->value('role_id'))->toBe(roleIdOf(Role::SYSTEM_ADMINISTRATOR));
})->group('FR-034');

it('NFR-010 the user.update audit row has role and unit values and only the names of personal fields', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $user = userWithRole(Role::DISPATCHER, ['email' => 'layla@example.com', 'phone' => '+963911000014']);
    $unit = newFieldUnit();

    $this->patchJson("/api/v1/admin/users/{$user->id}", [
        'role_id' => roleIdOf(Role::FIELD_UNIT_REPRESENTATIVE),
        'field_unit_id' => $unit,
        'email' => 'new.layla@example.com',
        'phone' => '+963911000015',
    ], bearer($admin))->assertOk();

    $row = AuditLog::query()->where('action', 'user.update')->sole();
    expect($row->actor_id)->toBe($admin->id)
        ->and($row->entity_id)->toBe($user->id)
        ->and($row->old_value)->toEqual(['role' => Role::DISPATCHER, 'field_unit_id' => null]) // jsonb reorders keys
        ->and($row->new_value)->toEqual(['role' => Role::FIELD_UNIT_REPRESENTATIVE, 'field_unit_id' => $unit, 'fields' => ['email', 'phone']]);

    $text = json_encode($row->toArray(), JSON_UNESCAPED_UNICODE);
    expect($text)->not->toContain('layla@example.com')->not->toContain('new.layla')->not->toContain('91100001');
})->group('NFR-010', 'H6', 'FR-034');

it('NFR-007 after a role change the old access token acts with the new role, never the old one', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $other = userWithRole(Role::SYSTEM_ADMINISTRATOR, ['email' => 'second.admin@example.com']);
    $dispatcher = userWithRole(Role::DISPATCHER, ['email' => 'layla@example.com']);
    $adminToken = tokenPairFor($this, 'second.admin@example.com')['access_token'];
    $dispatcherToken = tokenPairFor($this, 'layla@example.com')['access_token'];

    // Neither token carries a role or permission claim: authorization reads the database per request.
    foreach ([$adminToken, $dispatcherToken] as $token) {
        $claims = json_decode(base64_decode(strtr(explode('.', $token)[1], '-_', '+/')), true);
        expect(array_keys($claims))->not->toContain('role')->not->toContain('permissions')->not->toContain('role_id');
    }

    $this->patchJson("/api/v1/admin/users/{$other->id}", ['role_id' => roleIdOf(Role::DISPATCHER)], bearer($admin))->assertOk();
    $this->patchJson("/api/v1/admin/users/{$dispatcher->id}", ['role_id' => roleIdOf(Role::SYSTEM_ADMINISTRATOR)], bearer($admin))->assertOk();

    $this->getJson('/api/v1/admin/roles', ['Authorization' => "Bearer {$adminToken}"])->assertForbidden();
    $this->getJson('/api/v1/admin/roles', ['Authorization' => "Bearer {$dispatcherToken}"])->assertOk();
})->group('NFR-007', 'FR-034', 'FR-004');

it('FR-034 updating an unknown user is 404', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->patchJson('/api/v1/admin/users/0b0b0b0b-0000-4000-8000-000000000000', ['full_name' => 'X'], bearer($admin))
        ->assertNotFound()->assertMatchesContract();
})->group('FR-034');
