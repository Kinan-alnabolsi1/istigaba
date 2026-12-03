<?php

use App\Modules\Audit\Models\AuditLog;
use App\Modules\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/*
| FR-008 listReportTypes, FR-036 createReportType / updateReportType (docs/plans/S2.md B1, D-25, D-31,
| Q4, Q5, rev 3 change 2).
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    $this->fire = newReportType('الطوارئ المدنية', 'حريق', 'الدفاع المدني');
    $this->theft = newReportType('البلاغات الأمنية', 'سرقة', 'الشرطة');
    $this->sos = newReportType('طوارئ عامة', 'SOS عام', 'غرفة العمليات / الطوارئ العامة');
});

function newReportType(string $category, string $name, string $authority): int
{
    return (int) DB::table('report_types')->insertGetId([
        'category' => $category, 'name' => $name, 'responsible_authority' => $authority,
    ]);
}

/** @param array<string, string> $overrides @return array<string, string> */
function reportTypeBody(array $overrides = []): array
{
    return array_merge(['category' => 'الطوارئ المدنية', 'name' => 'انزلاق تربة', 'responsible_authority' => 'الدفاع المدني'], $overrides);
}

// ---- listReportTypes (FR-008, D-25) -------------------------------------------------------------

it('FR-008 D-25 the default list (manual_report) hides SOS عام; purpose=all shows it to staff', function (string $role) {
    $user = userWithRole($role);

    $manual = $this->getJson('/api/v1/report-types', bearer($user))->assertOk()->assertMatchesContract()->json('data');
    expect(array_column($manual, 'name'))->not->toContain('SOS عام')->toHaveCount(2);

    if (in_array($role, [Role::DISPATCHER, Role::SYSTEM_ADMINISTRATOR], true)) {
        $all = $this->getJson('/api/v1/report-types?purpose=all', bearer($user))->assertOk()->assertMatchesContract()->json('data');
        expect(array_column($all, 'name'))->toContain('SOS عام')->toHaveCount(3);
    } else {
        $this->getJson('/api/v1/report-types?purpose=all', bearer($user))->assertForbidden()->assertMatchesContract();
    }
})->with(Role::ALL)->group('FR-008', 'D-25', 'NFR-007');

it('FR-008 the list is ordered by category, then name (code-point order), with the contract fields only', function () {
    newReportType('الطوارئ المدنية', 'تسرب غاز', 'الدفاع المدني');
    $user = userWithRole(Role::CITIZEN);

    $data = $this->getJson('/api/v1/report-types?purpose=manual_report', bearer($user))->assertOk()->json('data');

    $pairs = array_map(fn (array $t) => [$t['category'], $t['name']], $data);
    $sorted = $pairs;
    usort($sorted, fn ($a, $b) => [$a[0], $a[1]] <=> [$b[0], $b[1]]);
    expect(array_keys($data[0]))->toBe(['id', 'category', 'name', 'responsible_authority'])
        ->and($pairs)->toHaveCount(3)
        ->and($pairs)->toBe($sorted);
})->group('FR-008');

it('FR-008 an unknown purpose is 422 and the list needs authentication', function () {
    $this->getJson('/api/v1/report-types?purpose=everything', bearer(userWithRole(Role::CITIZEN)))
        ->assertUnprocessable()->assertJsonValidationErrors(['purpose'])->assertMatchesContract();
    $this->getJson('/api/v1/report-types')->assertUnauthorized();
})->group('FR-008');

// ---- createReportType (FR-036) ------------------------------------------------------------------

it('FR-036 creates a report type (201) and writes report_type.create', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $type = $this->postJson('/api/v1/admin/report-types', reportTypeBody(), bearer($admin))
        ->assertCreated()->assertMatchesContract()->json();

    $row = AuditLog::query()->where('action', 'report_type.create')->sole();
    expect($row->actor_id)->toBe($admin->id)
        ->and($row->entity_type)->toBe('report_type')
        ->and($row->entity_id)->toBe((string) $type['id'])
        ->and($row->old_value)->toBeNull()
        ->and($row->new_value)->toEqual(['category' => 'الطوارئ المدنية', 'name' => 'انزلاق تربة', 'responsible_authority' => 'الدفاع المدني']);
})->group('FR-036', 'NFR-010');

it('FR-036 stores category, name and authority trimmed with inner whitespace collapsed', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->postJson('/api/v1/admin/report-types', [
        'category' => '  الطوارئ   المدنية ',
        'name' => "انزلاق\u{00A0}\u{00A0}تربة ",
        'responsible_authority' => ' الدفاع  المدني',
    ], bearer($admin))
        ->assertCreated()
        ->assertJsonPath('category', 'الطوارئ المدنية')
        ->assertJsonPath('name', 'انزلاق تربة')
        ->assertJsonPath('responsible_authority', 'الدفاع المدني');
})->group('FR-036');

it('FR-036 maxLength 50/100/100 is checked after normalization', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    // 102 characters as sent, 100 after collapsing the inner spaces: accepted.
    $this->postJson('/api/v1/admin/report-types', reportTypeBody(['name' => str_repeat('ن', 98).'   ن']), bearer($admin))
        ->assertCreated();
    $this->postJson('/api/v1/admin/report-types', reportTypeBody(['name' => str_repeat('ن', 101)]), bearer($admin))
        ->assertUnprocessable()->assertJsonValidationErrors(['name']);
    $this->postJson('/api/v1/admin/report-types', reportTypeBody(['category' => str_repeat('ت', 51)]), bearer($admin))
        ->assertUnprocessable()->assertJsonValidationErrors(['category']);
    $this->postJson('/api/v1/admin/report-types', reportTypeBody(['responsible_authority' => str_repeat('ج', 101)]), bearer($admin))
        ->assertUnprocessable()->assertJsonValidationErrors(['responsible_authority']);
})->group('FR-036');

it('FR-036 missing, blank or unknown fields are 422', function (array $body, string $field) {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->postJson('/api/v1/admin/report-types', $body, bearer($admin))
        ->assertUnprocessable()->assertJsonValidationErrors([$field])->assertMatchesContract();
})->with([
    'no name' => [['category' => 'الطوارئ المدنية', 'responsible_authority' => 'الدفاع المدني'], 'name'],
    'blank category' => [['category' => '   ', 'name' => 'x', 'responsible_authority' => 'y'], 'category'],
    'unknown field' => [['category' => 'a', 'name' => 'b', 'responsible_authority' => 'c', 'is_active' => true], 'is_active'],
])->group('FR-036');

it('FR-036 a duplicate (category, name) is 409 report_type_taken, also when it differs only by spaces, marks, tatweel or case', function (string $category, string $name) {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    newReportType('Traffic', 'Accident', 'Traffic Police');

    $this->postJson('/api/v1/admin/report-types', reportTypeBody(['category' => $category, 'name' => $name]), bearer($admin))
        ->assertStatus(409)->assertJson(['code' => 'report_type_taken'])->assertMatchesContract();

    expect(AuditLog::query()->count())->toBe(0);
})->with([
    'exact' => ['الطوارئ المدنية', 'حريق'],
    'trailing space' => ['الطوارئ المدنية ', 'حريق '],
    'zero-width space' => ['الطوارئ المدنية', "حر\u{200B}يق"],
    'tatweel' => ['الطوارئ المدنية', 'حريـق'],
    'right-to-left mark' => ["\u{200F}الطوارئ المدنية", 'حريق'],
    'latin case' => ['traffic', 'ACCIDENT'],
])->group('FR-036');

it('FR-036 the same name in another category is allowed', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->postJson('/api/v1/admin/report-types', reportTypeBody(['category' => 'المخاطر الصحية', 'name' => 'حريق']), bearer($admin))
        ->assertCreated();
})->group('FR-036');

it('FR-036 D-25 a new type named like the reserved SOS name is 409 protected_report_type', function (string $name) {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->postJson('/api/v1/admin/report-types', reportTypeBody(['category' => 'المخاطر الصحية', 'name' => $name]), bearer($admin))
        ->assertStatus(409)->assertJson(['code' => 'protected_report_type'])->assertMatchesContract();
})->with([
    'exact' => ['SOS عام'],
    'double space' => ['SOS  عام'],
    'padded' => [' SOS عام '],
    'no-break space' => ["SOS\u{00A0}عام"],
    'zero-width space' => ["SOS\u{200B} عام"],
    'right-to-left mark' => ["SOS\u{200F}عام"],
    'tatweel' => ['SOSـ عام'],
    'lower case' => ['sos عام'],
])->group('FR-036', 'D-25');

it('FR-036 a unique violation raised by the database (lost race) is still 409 report_type_taken', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    DB::listen(function ($query): void {
        static $done = false;
        if (! $done && str_starts_with(strtolower($query->sql), 'select') && str_contains($query->sql, 'report_types')) {
            $done = true;
            DB::table('report_types')->insert(['category' => 'الطوارئ المدنية', 'name' => 'انزلاق تربة', 'responsible_authority' => 'x']);
        }
    });

    $this->postJson('/api/v1/admin/report-types', reportTypeBody(), bearer($admin))
        ->assertStatus(409)->assertJson(['code' => 'report_type_taken']);
})->group('FR-036');

// ---- updateReportType (FR-036) ------------------------------------------------------------------

it('FR-036 updates a report type (200) and audits the changed fields old and new', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->patchJson("/api/v1/admin/report-types/{$this->fire}", ['responsible_authority' => 'الدفاع المدني والإطفاء'], bearer($admin))
        ->assertOk()->assertMatchesContract()->assertJsonPath('responsible_authority', 'الدفاع المدني والإطفاء');

    $row = AuditLog::query()->where('action', 'report_type.update')->sole();
    expect($row->entity_id)->toBe((string) $this->fire)
        ->and($row->old_value)->toBe(['responsible_authority' => 'الدفاع المدني'])
        ->and($row->new_value)->toBe(['responsible_authority' => 'الدفاع المدني والإطفاء']);
})->group('FR-036', 'NFR-010');

it('FR-036 keeping the own name is not a duplicate; taking another type\'s name is 409 report_type_taken', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->patchJson("/api/v1/admin/report-types/{$this->fire}", ['name' => 'حريق '], bearer($admin))->assertOk();
    $this->patchJson("/api/v1/admin/report-types/{$this->theft}", ['category' => 'الطوارئ المدنية', 'name' => 'حريق'], bearer($admin))
        ->assertStatus(409)->assertJson(['code' => 'report_type_taken']);
})->group('FR-036');

it('FR-036 D-25 the SOS type cannot be renamed or recategorised (409 protected_report_type)', function (array $body) {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->patchJson("/api/v1/admin/report-types/{$this->sos}", $body, bearer($admin))
        ->assertStatus(409)->assertJson(['code' => 'protected_report_type'])->assertMatchesContract();

    expect(DB::table('report_types')->where('id', $this->sos)->value('name'))->toBe('SOS عام')
        ->and(AuditLog::query()->count())->toBe(0);
})->with([
    'rename' => [['name' => 'SOS']],
    'recategorise' => [['category' => 'المخاطر الصحية']],
])->group('FR-036', 'D-25');

it('FR-036 D-25 the SOS authority can change, and sending the SOS name unchanged is allowed', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->patchJson("/api/v1/admin/report-types/{$this->sos}", ['name' => 'SOS عام', 'responsible_authority' => 'غرفة العمليات'], bearer($admin))
        ->assertOk()->assertJsonPath('name', 'SOS عام')->assertJsonPath('responsible_authority', 'غرفة العمليات');
})->group('FR-036', 'D-25');

it('FR-036 D-25 renaming another type to the reserved SOS name is 409 protected_report_type', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->patchJson("/api/v1/admin/report-types/{$this->fire}", ['name' => "sos\u{200B} عام"], bearer($admin))
        ->assertStatus(409)->assertJson(['code' => 'protected_report_type']);
})->group('FR-036', 'D-25');

it('FR-036 an empty body is 422 and an unknown id is 404', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->patchJson("/api/v1/admin/report-types/{$this->fire}", [], bearer($admin))->assertUnprocessable()->assertMatchesContract();
    $this->patchJson('/api/v1/admin/report-types/99999', ['name' => 'x'], bearer($admin))->assertNotFound()->assertMatchesContract();
})->group('FR-036');

it('NFR-007 report type writes need System Administrator with settings.manage', function () {
    $dispatcher = userWithRole(Role::DISPATCHER);
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->postJson('/api/v1/admin/report-types', reportTypeBody(), bearer($dispatcher))->assertForbidden();
    DB::table('role_permissions')
        ->where('role_id', roleIdOf(Role::SYSTEM_ADMINISTRATOR))
        ->where('permission_id', DB::table('permissions')->where('code', 'settings.manage')->value('id'))
        ->delete();
    $this->patchJson("/api/v1/admin/report-types/{$this->fire}", ['name' => 'x'], bearer($admin))->assertForbidden();
})->group('NFR-007', 'FR-036');
