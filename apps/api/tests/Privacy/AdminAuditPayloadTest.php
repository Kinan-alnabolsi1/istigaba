<?php

use App\Modules\Identity\Models\Role;
use Database\Factories\UserFactory;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/*
| S2 privacy checks (docs/plans/S2.md B7):
| - H6: audit rows from the S2 account and admin flows never contain an email, phone, password or token value.
| - H1: no audit row about a report has a Citizen actor (S2 Q9). Vacuous until S3 writes report rows; later
|   slices keep their report scenarios in this sweep.
| - H1: the S2 reference-data responses (field units, report types, public settings) carry no identity field.
*/

uses(RefreshDatabase::class);

beforeEach(fn () => seedIdentity());

/** Keys that identify a person; none may appear in the S2 reference-data responses. */
const S2_IDENTITY_KEYS = ['reporter_id', 'reporter', 'user_id', 'full_name', 'email', 'phone', 'device', 'last_known_location', 'actor', 'updated_by'];

/** @return list<string> every key at any depth */
function json_keys(mixed $value): array
{
    if (! is_array($value)) {
        return [];
    }
    $keys = [];
    foreach ($value as $key => $child) {
        if (is_string($key)) {
            $keys[] = $key;
        }
        array_push($keys, ...json_keys($child));
    }

    return $keys;
}

it('H6 NFR-010 audit rows from account and admin flows hold no email, phone, password or token value', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $secrets = ['first.email@example.com', '+963911000063', 'initial-pass-1', 'second.email@example.com', '+963911000064', 'changed-pass-2', 'own.new@example.com', '+963911000065'];

    // Admin flows (FR-034).
    $id = $this->postJson('/api/v1/admin/users', [
        'role_id' => roleIdOf(Role::CITIZEN), 'full_name' => 'Sara', 'email' => 'First.Email@example.com',
        'phone' => '+963911000063', 'password' => 'initial-pass-1',
    ], bearer($admin))->assertCreated()->json('id');
    $this->patchJson("/api/v1/admin/users/{$id}", ['email' => 'second.email@example.com', 'phone' => '+963911000064'], bearer($admin))->assertOk();
    $this->postJson("/api/v1/admin/users/{$id}/deactivate", [], bearer($admin))->assertOk();
    $this->postJson("/api/v1/admin/users/{$id}/reactivate", [], bearer($admin))->assertOk();

    // The user's own flows (D-38) and a lockout.
    $pair = tokenPairFor($this, 'second.email@example.com', 'initial-pass-1');
    $auth = ['Authorization' => "Bearer {$pair['access_token']}"];
    $this->patchJson('/api/v1/me', ['email' => 'own.new@example.com', 'phone' => '+963911000065'], $auth)->assertOk();
    $next = $this->postJson('/api/v1/me/password', ['current_password' => 'initial-pass-1', 'new_password' => 'changed-pass-2'], $auth)->assertOk()->json();
    foreach (range(1, 5) as $i) {
        $this->withServerVariables(['REMOTE_ADDR' => "10.9.0.{$i}"])
            ->postJson('/api/v1/auth/login', ['email' => 'own.new@example.com', 'password' => 'wrong-password'])->assertUnauthorized();
    }
    $secrets = [...$secrets, $pair['access_token'], $pair['refresh_token'], $next['access_token'], $next['refresh_token'], UserFactory::PASSWORD, 'wrong-password'];

    $rows = DB::table('audit_logs')->get();
    expect($rows->pluck('action')->unique()->sort()->values()->all())->toBe([
        'auth.lockout', 'user.create', 'user.disable', 'user.enable', 'user.password_change', 'user.profile_update', 'user.update',
    ]);
    $text = mb_strtolower(json_encode($rows->all(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    foreach ($secrets as $secret) {
        expect($text)->not->toContain(mb_strtolower($secret));
    }
})->group('H6', 'NFR-010', 'FR-034', 'D-38');

it('H1 no audit row about a report has a Citizen actor', function () {
    $offending = DB::table('audit_logs')
        ->join('users', 'users.id', '=', 'audit_logs.actor_id')
        ->join('roles', 'roles.id', '=', 'users.role_id')
        ->where('audit_logs.entity_type', 'report')
        ->where('roles.name', Role::CITIZEN)
        ->count();

    expect($offending)->toBe(0);
})->group('H1', 'NFR-010');

it('H1 field unit, report type and public settings responses carry no identity field', function () {
    $dispatcher = userWithRole(Role::DISPATCHER);
    $citizen = userWithRole(Role::CITIZEN);
    userWithRole(Role::FIELD_UNIT_REPRESENTATIVE); // a unit with a linked representative
    DB::table('report_types')->insert(['category' => 'الطوارئ المدنية', 'name' => 'حريق', 'responsible_authority' => 'الدفاع المدني']);
    DB::table('system_settings')->insert(['key' => 'sos_cancel_timeout_seconds', 'value' => '5']);

    $bodies = [
        $this->getJson('/api/v1/field-units', bearer($dispatcher))->assertOk()->json(),
        $this->getJson('/api/v1/report-types', bearer($citizen))->assertOk()->json(),
        $this->getJson('/api/v1/report-types?purpose=all', bearer($dispatcher))->assertOk()->json(),
        $this->getJson('/api/v1/settings/public', bearer($citizen))->assertOk()->json(),
    ];

    foreach ($bodies as $body) {
        expect(array_intersect(json_keys($body), S2_IDENTITY_KEYS))->toBe([]);
    }
})->group('H1', 'FR-021', 'FR-008', 'FR-006');
