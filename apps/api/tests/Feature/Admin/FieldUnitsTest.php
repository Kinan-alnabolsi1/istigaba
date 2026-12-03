<?php

use App\Modules\Audit\Models\AuditLog;
use App\Modules\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/*
| FR-021 listFieldUnits, D-37 createFieldUnit / updateFieldUnit (docs/plans/S2.md B2, Q13, Q14).
| No delete (D-37). The field_unit.updated broadcast comes in S6 (Q14).
*/

uses(RefreshDatabase::class);

beforeEach(fn () => seedIdentity());

/** @param array<string, mixed> $overrides @return array<string, mixed> */
function fieldUnitBody(array $overrides = []): array
{
    return array_merge(['name' => 'إسعاف المزة 4', 'unit_type' => 'إسعاف'], $overrides);
}

// ---- listFieldUnits (FR-021) --------------------------------------------------------------------

it('FR-021 lists field units with availability and location for Dispatcher and Administrator', function (string $role) {
    DB::table('field_units')->insert([
        'name' => 'شرطة المزة 2', 'unit_type' => 'شرطة', 'availability' => 'busy',
        'location' => DB::raw("ST_GeogFromText('SRID=4326;POINT(36.2466 33.509)')"), 'location_updated_at' => now(),
    ]);
    newFieldUnit('مرور المزة 1', 'مرور');

    $data = $this->getJson('/api/v1/field-units', bearer(userWithRole($role)))
        ->assertOk()->assertMatchesContract()->json('data');

    expect($data)->toHaveCount(2)
        ->and($data[0]['location'])->toBe(['latitude' => 33.509, 'longitude' => 36.2466])
        ->and($data[0]['availability'])->toBe('busy')
        ->and($data[1]['location'])->toBeNull()
        ->and($data[1]['location_updated_at'])->toBeNull();
})->with([Role::DISPATCHER, Role::SYSTEM_ADMINISTRATOR])->group('FR-021');

it('FR-021 filters by availability and unit_type', function () {
    DB::table('field_units')->insert([
        ['name' => 'A', 'unit_type' => 'شرطة', 'availability' => 'available'],
        ['name' => 'B', 'unit_type' => 'شرطة', 'availability' => 'offline'],
        ['name' => 'C', 'unit_type' => 'إسعاف', 'availability' => 'available'],
    ]);
    $dispatcher = userWithRole(Role::DISPATCHER);

    $available = $this->getJson('/api/v1/field-units?availability=available', bearer($dispatcher))->assertOk()->json('data');
    $police = $this->getJson('/api/v1/field-units?unit_type='.urlencode('شرطة'), bearer($dispatcher))->assertOk()->json('data');
    $both = $this->getJson('/api/v1/field-units?availability=offline&unit_type='.urlencode('شرطة'), bearer($dispatcher))->assertOk()->json('data');

    expect(array_column($available, 'name'))->toBe(['A', 'C'])
        ->and(array_column($police, 'name'))->toBe(['A', 'B'])
        ->and(array_column($both, 'name'))->toBe(['B']);
})->group('FR-021');

it('FR-021 an unknown availability value is 400 malformed_request', function () {
    $this->getJson('/api/v1/field-units?availability=sleeping', bearer(userWithRole(Role::DISPATCHER)))
        ->assertStatus(400)->assertJson(['code' => 'malformed_request'])->assertMatchesContract();
})->group('FR-021');

it('NFR-007 Citizen and Field Unit Representative cannot list field units', function (string $role) {
    $this->getJson('/api/v1/field-units', bearer(userWithRole($role)))->assertForbidden()->assertMatchesContract();
})->with([Role::CITIZEN, Role::FIELD_UNIT_REPRESENTATIVE])->group('NFR-007', 'FR-021');

// ---- createFieldUnit (D-37) ---------------------------------------------------------------------

it('D-37 creates a unit (201): available by default, no location until one is given', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->postJson('/api/v1/admin/field-units', fieldUnitBody(), bearer($admin))
        ->assertCreated()->assertMatchesContract()
        ->assertJsonPath('availability', 'available')
        ->assertJsonPath('location', null)
        ->assertJsonPath('location_updated_at', null);

    $unit = $this->postJson('/api/v1/admin/field-units', fieldUnitBody([
        'name' => 'إسعاف المزة 5',
        'availability' => 'offline',
        'location' => ['latitude' => 33.5008, 'longitude' => 36.2455],
    ]), bearer($admin))->assertCreated()->assertMatchesContract()->json();

    expect($unit['availability'])->toBe('offline')
        ->and($unit['location'])->toBe(['latitude' => 33.5008, 'longitude' => 36.2455])
        ->and($unit['location_updated_at'])->not->toBeNull();
})->group('D-37', 'FR-021');

it('D-37 stores name and unit_type trimmed with whitespace collapsed', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->postJson('/api/v1/admin/field-units', ['name' => " Mazzeh  Police\u{00A0}2 ", 'unit_type' => ' دفاع  مدني '], bearer($admin))
        ->assertCreated()->assertJsonPath('name', 'Mazzeh Police 2')->assertJsonPath('unit_type', 'دفاع مدني');
})->group('D-37');

it('D-37 a unit_type outside the four seeded types is accepted and returned unchanged (Q13)', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->postJson('/api/v1/admin/field-units', fieldUnitBody(['unit_type' => 'حرس الحدود']), bearer($admin))
        ->assertCreated()->assertJsonPath('unit_type', 'حرس الحدود');
})->group('D-37');

it('D-37 invalid bodies are 422', function (array $body, string $field) {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->postJson('/api/v1/admin/field-units', $body, bearer($admin))
        ->assertUnprocessable()->assertJsonValidationErrors([$field])->assertMatchesContract();
    expect(AuditLog::query()->count())->toBe(0);
})->with([
    'no name' => [['unit_type' => 'شرطة'], 'name'],
    'name too long after normalization' => [fieldUnitBody(['name' => str_repeat('ن', 151)]), 'name'],
    'unit_type too long' => [fieldUnitBody(['unit_type' => str_repeat('ش', 51)]), 'unit_type'],
    'unknown availability' => [fieldUnitBody(['availability' => 'sleeping']), 'availability'],
    'latitude out of range' => [fieldUnitBody(['location' => ['latitude' => 91, 'longitude' => 36]]), 'location.latitude'],
    'longitude out of range' => [fieldUnitBody(['location' => ['latitude' => 33, 'longitude' => -181]]), 'location.longitude'],
    'longitude missing' => [fieldUnitBody(['location' => ['latitude' => 33]]), 'location.longitude'],
    'extra location key' => [fieldUnitBody(['location' => ['latitude' => 33, 'longitude' => 36, 'altitude' => 700]]), 'location.altitude'],
    'location null' => [fieldUnitBody(['location' => null]), 'location'],
    'unknown field' => [fieldUnitBody(['is_active' => true]), 'is_active'],
])->group('D-37');

it('NFR-010 D-37 creation writes field_unit.create without coordinates', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $id = $this->postJson('/api/v1/admin/field-units', fieldUnitBody(['location' => ['latitude' => 33.5008, 'longitude' => 36.2455]]), bearer($admin))
        ->assertCreated()->json('id');

    $row = AuditLog::query()->where('action', 'field_unit.create')->sole();
    expect($row->actor_id)->toBe($admin->id)
        ->and($row->entity_type)->toBe('field_unit')
        ->and($row->entity_id)->toBe((string) $id)
        ->and($row->new_value)->toEqual(['name' => 'إسعاف المزة 4', 'unit_type' => 'إسعاف', 'availability' => 'available', 'has_location' => true])
        ->and(json_encode($row->toArray()))->not->toContain('33.5008');
})->group('NFR-010', 'D-37');

// ---- updateFieldUnit (D-37) ---------------------------------------------------------------------

it('D-37 updates availability and audits old and new values', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $unit = newFieldUnit('شرطة المزة 2', 'شرطة');

    $this->patchJson("/api/v1/admin/field-units/{$unit}", ['availability' => 'busy'], bearer($admin))
        ->assertOk()->assertMatchesContract()->assertJsonPath('availability', 'busy');

    $row = AuditLog::query()->where('action', 'field_unit.update')->sole();
    expect($row->entity_id)->toBe((string) $unit)
        ->and($row->old_value)->toBe(['availability' => 'available'])
        ->and($row->new_value)->toBe(['availability' => 'busy']);
})->group('D-37', 'NFR-010');

it('D-37 a location change sets location_updated_at and is audited as location_changed, without coordinates', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $unit = newFieldUnit();

    $this->patchJson("/api/v1/admin/field-units/{$unit}", ['location' => ['latitude' => 33.5121, 'longitude' => 36.3148]], bearer($admin))
        ->assertOk()
        ->assertJsonPath('location', ['latitude' => 33.5121, 'longitude' => 36.3148])
        ->assertJsonPath('location_updated_at', fn ($v) => is_string($v));

    $row = AuditLog::query()->where('action', 'field_unit.update')->sole();
    expect($row->old_value)->toBeNull()
        ->and($row->new_value)->toBe(['location_changed' => true])
        ->and(json_encode($row->toArray()))->not->toContain('33.5121');
})->group('D-37', 'NFR-010');

it('D-37 an empty body is 422; an unknown or non-numeric id is 404', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $unit = newFieldUnit();

    $this->patchJson("/api/v1/admin/field-units/{$unit}", [], bearer($admin))->assertUnprocessable()->assertMatchesContract();
    $this->patchJson('/api/v1/admin/field-units/99999', ['availability' => 'busy'], bearer($admin))->assertNotFound()->assertMatchesContract();
    $this->patchJson('/api/v1/admin/field-units/abc', ['availability' => 'busy'], bearer($admin))->assertNotFound();
})->group('D-37');

it('D-37 there is no delete operation', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $unit = newFieldUnit();

    $this->deleteJson("/api/v1/admin/field-units/{$unit}", [], bearer($admin))->assertNotFound();
    expect(DB::table('field_units')->where('id', $unit)->exists())->toBeTrue();
})->group('D-37');

it('NFR-007 unit writes need System Administrator with field_unit.manage', function () {
    $dispatcher = userWithRole(Role::DISPATCHER);
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $unit = newFieldUnit();

    $this->postJson('/api/v1/admin/field-units', fieldUnitBody(), bearer($dispatcher))->assertForbidden();
    DB::table('role_permissions')
        ->where('role_id', roleIdOf(Role::SYSTEM_ADMINISTRATOR))
        ->where('permission_id', DB::table('permissions')->where('code', 'field_unit.manage')->value('id'))
        ->delete();
    $this->patchJson("/api/v1/admin/field-units/{$unit}", ['availability' => 'busy'], bearer($admin))->assertForbidden();
})->group('NFR-007', 'D-37');
