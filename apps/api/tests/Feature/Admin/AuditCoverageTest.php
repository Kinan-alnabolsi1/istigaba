<?php

use App\Modules\Audit\Models\AuditLog;
use App\Modules\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Contract\Concerns\ContractValidator;

/*
| S2 exit criterion "audit entries for every admin write" (docs/plans/S2.md B6, H4, NFR-010).
| Every non-GET operation under /admin in openapi.yaml must be in admin_write_scenarios(), except those of
| later slices listed in ADMIN_WRITES_OF_LATER_SLICES; adding an admin write without a scenario fails here.
*/

uses(RefreshDatabase::class);

/** Admin write operations that later slices implement (and cover with their own audit tests). */
const ADMIN_WRITES_OF_LATER_SLICES = []; // S4 implemented revealAnonymousReporterIdentity, the last one

/**
 * operationId => [method, path (with {placeholders}), body, expected audit action]. Placeholders are filled
 * from the fixtures built in beforeEach.
 *
 * @return array<string, array{0: string, 1: string, 2: array<string, mixed>, 3: string}>
 */
function admin_write_scenarios(): array
{
    return [
        'reviewCitizenDocuments' => ['post', '/admin/users/{citizenId}/identity', ['decision' => 'approved', 'revision' => 1], 'citizen.documents_review'],
        'createUser' => ['post', '/admin/users', ['role_id' => '{dispatcherRoleId}', 'full_name' => 'New User', 'email' => 'new.user@example.com', 'password' => 'initial-pass'], 'user.create'],
        'updateUser' => ['patch', '/admin/users/{userId}', ['full_name' => 'Renamed'], 'user.update'],
        'deactivateUser' => ['post', '/admin/users/{userId}/deactivate', [], 'user.disable'],
        'reactivateUser' => ['post', '/admin/users/{inactiveUserId}/reactivate', [], 'user.enable'],
        'replaceRolePermissions' => ['put', '/admin/roles/{dispatcherRoleId}/permissions', ['permission_ids' => ['{reportViewPermissionId}']], 'role.permissions_replace'],
        'createReportType' => ['post', '/admin/report-types', ['category' => 'الطوارئ المدنية', 'name' => 'انزلاق تربة', 'responsible_authority' => 'الدفاع المدني'], 'report_type.create'],
        'updateReportType' => ['patch', '/admin/report-types/{reportTypeId}', ['responsible_authority' => 'الدفاع المدني والإطفاء'], 'report_type.update'],
        'createFieldUnit' => ['post', '/admin/field-units', ['name' => 'إسعاف المزة 4', 'unit_type' => 'إسعاف'], 'field_unit.create'],
        'updateFieldUnit' => ['patch', '/admin/field-units/{fieldUnitId}', ['availability' => 'busy'], 'field_unit.update'],
        'updateSetting' => ['put', '/admin/settings/sos_cancel_timeout_seconds', ['value' => '7'], 'setting.update'],
        'revealAnonymousReporterIdentity' => ['post', '/admin/reports/{anonymousReportId}/reporter-identity/reveal', ['reason' => 'False-report investigation.'], 'identity.reveal'],
    ];
}

/** @param array<string, string|int> $fixtures */
function fill_placeholders(mixed $value, array $fixtures): mixed
{
    if (is_array($value)) {
        return array_map(fn ($v) => fill_placeholders($v, $fixtures), $value);
    }
    if (is_string($value) && preg_match('/^\{(\w+)\}$/', $value, $m) === 1) {
        return $fixtures[$m[1]];
    }

    return is_string($value) ? strtr($value, array_combine(
        array_map(fn ($k) => '{'.$k.'}', array_keys($fixtures)),
        array_map('strval', array_values($fixtures)),
    )) : $value;
}

beforeEach(function () {
    seedIdentity();
    $this->admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    DB::table('system_settings')->insert(['key' => 'sos_cancel_timeout_seconds', 'value' => '5']);
    $this->fixtures = [
        'dispatcherRoleId' => roleIdOf(Role::DISPATCHER),
        'reportViewPermissionId' => (int) DB::table('permissions')->where('code', 'report.view')->value('id'),
        'userId' => userWithRole(Role::DISPATCHER)->id,
        'inactiveUserId' => userWithRole(Role::DISPATCHER, ['is_active' => false])->id,
        'reportTypeId' => (int) DB::table('report_types')->insertGetId(['category' => 'الطوارئ المدنية', 'name' => 'حريق', 'responsible_authority' => 'الدفاع المدني']),
        'fieldUnitId' => newFieldUnit(),
    ];
    $anonymousReportId = (string) Str::uuid();
    DB::table('reports')->insert([
        'id' => $anonymousReportId, 'reporter_id' => userWithRole(Role::CITIZEN)->id, 'report_type_id' => $this->fixtures['reportTypeId'],
        'source' => 'manual', 'is_anonymous' => true, 'description' => 'Anonymous report', 'current_status' => 'received',
        'created_at' => now(), 'updated_at' => now(),
    ]);
    $this->fixtures['anonymousReportId'] = $anonymousReportId;
});

it('NFR-010 H4 every admin write operation writes exactly one audit row with its action', function (string $operationId) {
    [$method, $path, $body, $action] = admin_write_scenarios()[$operationId];
    if ($operationId === 'reviewCitizenDocuments') {
        $citizenId = userWithRole(Role::CITIZEN)->id;
        $this->fixtures['citizenId'] = $citizenId;
        DB::table('citizen_identities')->insert([
            'user_id' => $citizenId, 'email_verified_at' => now(),
            'id_front' => encrypt('test front'), 'id_back' => encrypt('test back'),
        ]);
    }
    $before = AuditLog::query()->count();

    $response = $this->json(strtoupper($method), '/api/v1'.fill_placeholders($path, $this->fixtures), fill_placeholders($body, $this->fixtures), bearer($this->admin));

    expect($response->status())->toBeLessThan(300);
    $response->assertMatchesContract();
    expect(AuditLog::query()->count())->toBe($before + 1);
    $row = AuditLog::query()->orderByDesc('id')->firstOrFail();
    expect($row->action)->toBe($action)
        ->and($row->actor_id)->toBe($this->admin->id);
})->with(array_keys(admin_write_scenarios()))->group('NFR-010', 'H4', 'FR-034', 'FR-036', 'FR-004');

it('NFR-010 the scenarios cover every non-GET /admin operation in openapi.yaml', function () {
    $operations = [];
    foreach (ContractValidator::document()['paths'] as $path => $methods) {
        if (! str_starts_with($path, '/admin/')) {
            continue;
        }
        foreach ($methods as $method => $operation) {
            if (in_array($method, ['post', 'put', 'patch', 'delete'], true) && is_array($operation)) {
                $operations[] = (string) $operation['operationId'];
            }
        }
    }

    expect(array_values(array_diff($operations, ADMIN_WRITES_OF_LATER_SLICES)))->toEqualCanonicalizing(array_keys(admin_write_scenarios()));
})->group('NFR-010', 'H4');
