<?php

use App\Modules\Assignments\Events\FieldUnitUpdated;
use App\Modules\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    $this->unit = newFieldUnit('Mazzeh Police 2', 'شرطة');
    $this->rep = representativeOf($this->unit);
});

it('FR-021 S7-G1 a representative reads the own unit', function () {
    $this->getJson('/api/v1/field/unit', bearer($this->rep))->assertOk()->assertMatchesContract()
        ->assertJson(['id' => $this->unit, 'name' => 'Mazzeh Police 2', 'unit_type' => 'شرطة', 'availability' => 'available', 'location' => null]);
})->group('FR-021');

it('FR-021 updates availability and location, sets location_updated_at and tells operations', function () {
    Event::fake([FieldUnitUpdated::class]);

    $response = $this->patchJson('/api/v1/field/unit', ['availability' => 'busy', 'location' => ['latitude' => 33.509, 'longitude' => 36.2466]], bearer($this->rep))
        ->assertOk()->assertMatchesContract();

    expect($response->json('availability'))->toBe('busy')
        ->and($response->json('location'))->toBe(['latitude' => 33.509, 'longitude' => 36.2466])
        ->and($response->json('location_updated_at'))->not->toBeNull();
    Event::assertDispatched(FieldUnitUpdated::class, fn (FieldUnitUpdated $e) => $e->broadcastOn()[0]->name === 'private-operations'
        && $e->broadcastWith()['data']['availability'] === 'busy');
    expect(DB::table('audit_logs')->count())->toBe(0);
})->group('FR-021', 'NFR-002');

it('FR-021 availability alone keeps the stored location and its time', function () {
    $this->patchJson('/api/v1/field/unit', ['location' => ['latitude' => 33.5, 'longitude' => 36.2]], bearer($this->rep))->assertOk();
    $stamp = DB::table('field_units')->where('id', $this->unit)->value('location_updated_at');

    $this->patchJson('/api/v1/field/unit', ['availability' => 'offline'], bearer($this->rep))->assertOk()
        ->assertJsonPath('location', ['latitude' => 33.5, 'longitude' => 36.2]);

    expect(DB::table('field_units')->where('id', $this->unit)->value('location_updated_at'))->toBe($stamp);
})->group('FR-021', 'D-21');

it('FR-021 the body is strict: at least one known field and valid values', function (array $body, string $field) {
    $this->patchJson('/api/v1/field/unit', $body, bearer($this->rep))->assertStatus(422)->assertMatchesContract()->assertJsonValidationErrors($field);
})->with([
    'empty' => [[], 'body'],
    'bad availability' => [['availability' => 'sleeping'], 'availability'],
    'latitude out of range' => [['location' => ['latitude' => 91, 'longitude' => 0]], 'location.latitude'],
    'missing longitude' => [['location' => ['latitude' => 33]], 'location.longitude'],
    'unknown field' => [['name' => 'Renamed'], 'name'],
    'extra location key' => [['location' => ['latitude' => 33, 'longitude' => 36, 'accuracy' => 5]], 'location.accuracy'],
])->group('FR-021');

it('FR-021 NFR-007 without a unit 403; other roles 403; anonymous 401', function () {
    $loner = userWithRole('Field Unit Representative', ['field_unit_id' => null]);
    $this->getJson('/api/v1/field/unit', bearer($loner))->assertForbidden()->assertMatchesContract();
    $this->patchJson('/api/v1/field/unit', ['availability' => 'busy'], bearer($loner))->assertForbidden()->assertMatchesContract();
    $this->getJson('/api/v1/field/unit', bearer(userWithRole(Role::DISPATCHER)))->assertForbidden();
    $this->getJson('/api/v1/field/unit')->assertUnauthorized();
})->group('FR-021', 'NFR-007');

it('NFR-011 S7-D10 location updates share the 10 per minute limiter and answer the documented 429', function () {
    config(['rate-limits.location.per_minute' => 2]);

    $this->patchJson('/api/v1/field/unit', ['availability' => 'busy'], bearer($this->rep))->assertOk();
    $this->patchJson('/api/v1/field/unit', ['availability' => 'available'], bearer($this->rep))->assertOk();
    $this->patchJson('/api/v1/field/unit', ['availability' => 'busy'], bearer($this->rep))
        ->assertStatus(429)->assertMatchesContract()->assertJsonPath('code', 'rate_limited')->assertHeader('Retry-After');
})->group('NFR-011', 'FR-021');

it('FR-021 S7-D11 the admin unit writes also broadcast field_unit.updated', function () {
    Event::fake([FieldUnitUpdated::class]);
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $this->postJson('/api/v1/admin/field-units', ['name' => 'Kafr Sousa Ambulance 1', 'unit_type' => 'إسعاف'], bearer($admin))->assertCreated();
    $this->patchJson("/api/v1/admin/field-units/{$this->unit}", ['availability' => 'busy'], bearer($admin))->assertOk();

    Event::assertDispatchedTimes(FieldUnitUpdated::class, 2);
})->group('FR-021', 'NFR-002');
