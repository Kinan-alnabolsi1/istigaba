<?php

use App\Modules\Identity\Models\Role;
use Illuminate\Broadcasting\BroadcastManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

/*
| S6-D5/D6 (REALTIME_EVENTS §1): every private channel subscription is authorized by the backend with the same
| RBAC, ownership and is_active rules as REST, at POST /broadcasting/auth with the Bearer JWT.
*/

beforeEach(function () {
    // The test environment broadcasts to `null`; channel auth needs a signing broadcaster.
    config([
        'broadcasting.default' => 'reverb',
        'broadcasting.connections.reverb.key' => 'test-app-key',
        'broadcasting.connections.reverb.secret' => 'test-app-secret',
        'broadcasting.connections.reverb.app_id' => 'test-app',
    ]);
    app(BroadcastManager::class)->purge('reverb');
    require base_path('routes/channels.php');
    seedIdentity();
});

function s6Subscribe(object $test, string $channel, ?object $user)
{
    return $test->postJson('/broadcasting/auth', ['socket_id' => '1234.5678', 'channel_name' => $channel], $user === null ? [] : bearer($user));
}

it('NFR-007 an active dispatcher may subscribe to private-operations and receives a signature', function () {
    $response = s6Subscribe($this, 'private-operations', userWithRole(Role::DISPATCHER))->assertOk();

    $expected = 'test-app-key:'.hash_hmac('sha256', '1234.5678:private-operations', 'test-app-secret');
    expect($response->json('auth'))->toBe($expected);
})->group('NFR-007', 'NFR-002');

it('NFR-007 D-21b nobody else may subscribe to private-operations', function (string $role) {
    s6Subscribe($this, 'private-operations', userWithRole($role))->assertForbidden()->assertJsonPath('code', 'forbidden');
})->with([Role::CITIZEN, Role::FIELD_UNIT_REPRESENTATIVE, Role::SYSTEM_ADMINISTRATOR])->group('NFR-007', 'NFR-013');

it('NFR-007 a dispatcher without report.view or a deactivated dispatcher is refused', function () {
    $inactive = userWithRole(Role::DISPATCHER);
    $token = bearer($inactive);
    DB::table('users')->where('id', $inactive->id)->update(['is_active' => false]);
    $this->postJson('/broadcasting/auth', ['socket_id' => '1234.5678', 'channel_name' => 'private-operations'], $token)->assertStatus(403);

    DB::table('role_permissions')->where('role_id', roleIdOf(Role::DISPATCHER))
        ->where('permission_id', DB::table('permissions')->where('code', 'report.view')->value('id'))->delete();
    s6Subscribe($this, 'private-operations', userWithRole(Role::DISPATCHER))->assertForbidden();
})->group('NFR-007', 'NFR-006');

it('NFR-007 without a token the channel endpoint is 401', function () {
    s6Subscribe($this, 'private-operations', null)->assertUnauthorized()->assertJsonPath('code', 'unauthenticated');
})->group('NFR-007');

it('FR-011 NFR-013 a user may subscribe only to their own private-user channel, whatever the role', function (string $role) {
    $user = userWithRole($role);
    $other = userWithRole(Role::CITIZEN);

    s6Subscribe($this, "private-user.{$user->id}", $user)->assertOk();
    s6Subscribe($this, "private-user.{$other->id}", $user)->assertForbidden();
})->with([Role::CITIZEN, Role::DISPATCHER, Role::FIELD_UNIT_REPRESENTATIVE, Role::SYSTEM_ADMINISTRATOR])->group('FR-011', 'NFR-013', 'NFR-007');

it('NFR-007 a representative may subscribe only to the channel of their own field unit', function () {
    $unit = newFieldUnit();
    $otherUnit = newFieldUnit('Mazzeh Police 3');
    $rep = userWithRole(Role::FIELD_UNIT_REPRESENTATIVE, ['field_unit_id' => $unit]);

    s6Subscribe($this, "private-field-unit.{$unit}", $rep)->assertOk();
    s6Subscribe($this, "private-field-unit.{$otherUnit}", $rep)->assertForbidden();
    s6Subscribe($this, "private-field-unit.{$unit}", userWithRole(Role::DISPATCHER))->assertForbidden();
})->group('NFR-007');

it('NFR-007 unknown or public channels are refused', function () {
    $dispatcher = userWithRole(Role::DISPATCHER);
    s6Subscribe($this, 'operations', $dispatcher)->assertForbidden();
    s6Subscribe($this, 'private-report-chat.1', $dispatcher)->assertForbidden();
    s6Subscribe($this, 'private-anything', $dispatcher)->assertForbidden();
})->group('NFR-007');
