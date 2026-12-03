<?php

use App\Modules\Audit\Models\AuditLog;
use App\Modules\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/* FR-034 deactivateUser / reactivateUser (docs/plans/S2.md A5, Q4). */

uses(RefreshDatabase::class);

beforeEach(fn () => seedIdentity());

it('FR-034 deactivation sets is_active false, revokes every refresh token and writes user.disable', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $user = userWithRole(Role::DISPATCHER, ['email' => 'layla@example.com']);
    tokenPairFor($this, 'layla@example.com');
    tokenPairFor($this, 'layla@example.com');

    $this->postJson("/api/v1/admin/users/{$user->id}/deactivate", [], bearer($admin))
        ->assertOk()
        ->assertMatchesContract()
        ->assertJsonPath('is_active', false);

    expect(DB::table('refresh_tokens')->where('user_id', $user->id)->whereNull('revoked_at')->count())->toBe(0);
    $row = AuditLog::query()->where('action', 'user.disable')->sole();
    expect($row->actor_id)->toBe($admin->id)
        ->and($row->entity_id)->toBe($user->id)
        ->and($row->old_value)->toBe(['is_active' => true])
        ->and($row->new_value)->toBe(['is_active' => false, 'refresh_tokens_revoked' => 2]);
})->group('FR-034', 'NFR-010');

it('FR-034 a deactivated user is refused on the next request, on refresh and on login', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $user = userWithRole(Role::DISPATCHER, ['email' => 'layla@example.com']);
    $pair = tokenPairFor($this, 'layla@example.com');
    $this->getJson('/api/v1/me', ['Authorization' => "Bearer {$pair['access_token']}"])->assertOk();

    $this->postJson("/api/v1/admin/users/{$user->id}/deactivate", [], bearer($admin))->assertOk();

    $this->getJson('/api/v1/me', ['Authorization' => "Bearer {$pair['access_token']}"])->assertUnauthorized();
    $this->postJson('/api/v1/auth/refresh', ['refresh_token' => $pair['refresh_token']])->assertUnauthorized();
    $this->postJson('/api/v1/auth/login', ['email' => 'layla@example.com', 'password' => 'password-123'])
        ->assertJson(['code' => 'account_deactivated']);
})->group('FR-034', 'NFR-006');

it('FR-034 the user update, token revocation and audit row are one transaction', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $user = userWithRole(Role::DISPATCHER, ['email' => 'layla@example.com']);
    tokenPairFor($this, 'layla@example.com');
    AuditLog::creating(fn () => throw new RuntimeException('audit store down'));

    $this->postJson("/api/v1/admin/users/{$user->id}/deactivate", [], bearer($admin))->assertStatus(500);

    expect(DB::table('users')->where('id', $user->id)->value('is_active'))->toBeTrue()
        ->and(DB::table('refresh_tokens')->where('user_id', $user->id)->whereNull('revoked_at')->count())->toBe(1);
})->group('FR-034', 'H4');

it('FR-034 deactivating your own account is 409 cannot_modify_self', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->postJson("/api/v1/admin/users/{$admin->id}/deactivate", [], bearer($admin))
        ->assertStatus(409)->assertJson(['code' => 'cannot_modify_self'])->assertMatchesContract();

    expect(DB::table('users')->where('id', $admin->id)->value('is_active'))->toBeTrue();
})->group('FR-034');

it('FR-034 a no-op deactivate or reactivate is 409 invalid_state_transition with no audit row', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $inactive = userWithRole(Role::DISPATCHER, ['is_active' => false]);
    $active = userWithRole(Role::DISPATCHER);

    $this->postJson("/api/v1/admin/users/{$inactive->id}/deactivate", [], bearer($admin))
        ->assertStatus(409)->assertJson(['code' => 'invalid_state_transition'])->assertMatchesContract();
    $this->postJson("/api/v1/admin/users/{$active->id}/reactivate", [], bearer($admin))
        ->assertStatus(409)->assertJson(['code' => 'invalid_state_transition'])->assertMatchesContract();

    expect(AuditLog::query()->count())->toBe(0);
})->group('FR-034', 'NFR-010');

it('FR-034 reactivation restores login, keeps old refresh tokens revoked and writes user.enable', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $user = userWithRole(Role::DISPATCHER, ['email' => 'layla@example.com']);
    $old = tokenPairFor($this, 'layla@example.com');
    $this->postJson("/api/v1/admin/users/{$user->id}/deactivate", [], bearer($admin))->assertOk();

    $this->postJson("/api/v1/admin/users/{$user->id}/reactivate", [], bearer($admin))
        ->assertOk()->assertMatchesContract()->assertJsonPath('is_active', true);

    $this->postJson('/api/v1/auth/refresh', ['refresh_token' => $old['refresh_token']])->assertUnauthorized();
    tokenPairFor($this, 'layla@example.com');
    $row = AuditLog::query()->where('action', 'user.enable')->sole();
    expect($row->old_value)->toBe(['is_active' => false])->and($row->new_value)->toBe(['is_active' => true]);
})->group('FR-034', 'NFR-010');

it('FR-034 deactivating or reactivating an unknown user is 404', function (string $verb) {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->postJson("/api/v1/admin/users/0b0b0b0b-0000-4000-8000-000000000000/{$verb}", [], bearer($admin))
        ->assertNotFound()->assertMatchesContract();
})->with(['deactivate', 'reactivate'])->group('FR-034');
