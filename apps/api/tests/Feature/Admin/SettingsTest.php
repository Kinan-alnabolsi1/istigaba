<?php

use App\Modules\Audit\Models\AuditLog;
use App\Modules\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/*
| FR-036 listSettings / updateSetting, FR-006 getPublicSettings (docs/plans/S2.md B3, Q10, D-12).
| Ranges (owner, Q10): sos_cancel_timeout_seconds 3-30, location_freshness_minutes 1-1440,
| alert_max_radius_m 100-50000.
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    foreach (['sos_cancel_timeout_seconds' => '5', 'location_freshness_minutes' => '15', 'alert_max_radius_m' => '50000'] as $key => $value) {
        DB::table('system_settings')->insert(['key' => $key, 'value' => $value, 'description' => 'test']);
    }
});

it('FR-036 lists the three settings with updated_by null until changed', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $data = $this->getJson('/api/v1/admin/settings', bearer($admin))->assertOk()->assertMatchesContract()->json('data');

    expect(array_column($data, 'value', 'key'))->toBe([
        'alert_max_radius_m' => '50000',
        'location_freshness_minutes' => '15',
        'sos_cancel_timeout_seconds' => '5',
    ])->and(array_column($data, 'updated_by'))->toBe([null, null, null]);
})->group('FR-036');

it('FR-036 updates a value, sets updated_by and updated_at, and audits old and new value', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR, ['full_name' => 'Nader Qasem']);
    $this->travelTo(now()->addMinute());

    $setting = $this->putJson('/api/v1/admin/settings/sos_cancel_timeout_seconds', ['value' => '10'], bearer($admin))
        ->assertOk()->assertMatchesContract()->json();

    expect($setting['value'])->toBe('10')
        ->and($setting['updated_by'])->toBe(['id' => $admin->id, 'full_name' => 'Nader Qasem']);
    $row = AuditLog::query()->where('action', 'setting.update')->sole();
    expect($row->actor_id)->toBe($admin->id)
        ->and($row->entity_type)->toBe('system_setting')
        ->and($row->entity_id)->toBe('sos_cancel_timeout_seconds')
        ->and($row->old_value)->toBe(['value' => '5'])
        ->and($row->new_value)->toBe(['value' => '10']);
    $listed = collect($this->getJson('/api/v1/admin/settings', bearer($admin))->json('data'))->firstWhere('key', 'sos_cancel_timeout_seconds');
    expect($listed['updated_by']['id'])->toBe($admin->id);
})->group('FR-036', 'NFR-010');

it('FR-036 an unknown key is 404 and creates nothing', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->putJson('/api/v1/admin/settings/max_upload_mb', ['value' => '10'], bearer($admin))
        ->assertNotFound()->assertMatchesContract();

    expect(DB::table('system_settings')->count())->toBe(3)
        ->and(AuditLog::query()->count())->toBe(0);
})->group('FR-036');

it('FR-036 each key accepts its range limits and rejects values outside them with 422', function (string $key, string $value, bool $ok) {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $response = $this->putJson("/api/v1/admin/settings/{$key}", ['value' => $value], bearer($admin));

    if ($ok) {
        $response->assertOk()->assertJsonPath('value', $value);
    } else {
        $response->assertUnprocessable()->assertJsonValidationErrors(['value'])->assertMatchesContract();
        expect(AuditLog::query()->count())->toBe(0);
    }
})->with([
    'sos min' => ['sos_cancel_timeout_seconds', '3', true],
    'sos max' => ['sos_cancel_timeout_seconds', '30', true],
    'sos below' => ['sos_cancel_timeout_seconds', '2', false],
    'sos above' => ['sos_cancel_timeout_seconds', '31', false],
    'freshness min' => ['location_freshness_minutes', '1', true],
    'freshness max' => ['location_freshness_minutes', '1440', true],
    'freshness zero' => ['location_freshness_minutes', '0', false],
    'freshness above' => ['location_freshness_minutes', '1441', false],
    'radius min' => ['alert_max_radius_m', '100', true],
    'radius max (hard limit)' => ['alert_max_radius_m', '50000', true],
    'radius below' => ['alert_max_radius_m', '99', false],
    'radius above the 50 km hard limit' => ['alert_max_radius_m', '50001', false],
])->group('FR-036');

it('FR-036 a value must be a canonical integer string', function (mixed $value) {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->putJson('/api/v1/admin/settings/sos_cancel_timeout_seconds', ['value' => $value], bearer($admin))
        ->assertUnprocessable()->assertJsonValidationErrors(['value']);
})->with([
    'decimal' => ['5.0'],
    'leading zero' => ['05'],
    'inner space' => ['1 0'],
    'sign' => ['+5'],
    'not a number' => ['five'],
    'json number instead of string' => [5],
    'empty' => [''],
])->group('FR-036');

it('FR-036 the body accepts only value', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->putJson('/api/v1/admin/settings/sos_cancel_timeout_seconds', ['value' => '5', 'description' => 'x'], bearer($admin))
        ->assertUnprocessable()->assertJsonValidationErrors(['description']);
})->group('FR-036');

it('FR-006 D-12 public settings return only sos_cancel_timeout_seconds, as an integer, to every role', function (string $role) {
    $user = userWithRole($role);

    $this->getJson('/api/v1/settings/public', bearer($user))
        ->assertOk()->assertMatchesContract()->assertExactJson(['sos_cancel_timeout_seconds' => 5]);
})->with(Role::ALL)->group('FR-006', 'FR-036', 'D-12');

it('FR-006 public settings reflect an admin update on the next request', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $citizen = userWithRole(Role::CITIZEN);

    $this->putJson('/api/v1/admin/settings/sos_cancel_timeout_seconds', ['value' => '7'], bearer($admin))->assertOk();

    $this->getJson('/api/v1/settings/public', bearer($citizen))->assertExactJson(['sos_cancel_timeout_seconds' => 7]);
})->group('FR-006', 'FR-036');

it('NFR-007 settings need System Administrator with settings.manage; public settings need authentication', function () {
    $dispatcher = userWithRole(Role::DISPATCHER);

    $this->getJson('/api/v1/admin/settings', bearer($dispatcher))->assertForbidden()->assertMatchesContract();
    $this->putJson('/api/v1/admin/settings/sos_cancel_timeout_seconds', ['value' => '6'], bearer($dispatcher))->assertForbidden();
    $this->getJson('/api/v1/settings/public')->assertUnauthorized();
})->group('NFR-007', 'FR-036');
