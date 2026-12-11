<?php

use App\Modules\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    $this->dispatcher = userWithRole(Role::DISPATCHER);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->type = insertReportType();
    $this->unitA = newFieldUnit('Unit A');
    $this->unitB = newFieldUnit('Unit B');
});

it('FR-026 lists the whole assignment history newest first, cancelled included', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'assigned']);
    $old = insertAssignment($id, $this->unitA, $this->dispatcher, 'cancelled', ['assigned_at' => now()->subHour()]);
    $new = insertAssignment($id, $this->unitB, $this->dispatcher, 'assigned', ['assigned_at' => now()]);

    $response = $this->getJson("/api/v1/operations/reports/{$id}/assignments", bearer($this->dispatcher))->assertOk()->assertMatchesContract();

    expect(array_column($response->json('data'), 'id'))->toBe([$new, $old])
        ->and($response->json('data.1.is_active'))->toBeFalse()
        ->and($response->json('data.0.is_active'))->toBeTrue();
})->group('FR-026');

it('FR-026 an unknown report has no history (404); a report without assignments has an empty one', function () {
    $this->getJson('/api/v1/operations/reports/'.Str::uuid().'/assignments', bearer($this->dispatcher))->assertNotFound()->assertMatchesContract();
    $id = insertReport($this->citizen, $this->type);
    $this->getJson("/api/v1/operations/reports/{$id}/assignments", bearer($this->dispatcher))->assertOk()->assertJsonPath('data', []);
})->group('FR-026');

it('FR-026 returns the active assignment, 404 when there is none', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'en_route']);
    $this->getJson("/api/v1/operations/reports/{$id}/assignments/active", bearer($this->dispatcher))->assertNotFound()->assertMatchesContract();
    insertAssignment($id, $this->unitA, $this->dispatcher, 'cancelled');
    $active = insertAssignment($id, $this->unitB, $this->dispatcher, 'en_route');

    $this->getJson("/api/v1/operations/reports/{$id}/assignments/active", bearer($this->dispatcher))
        ->assertOk()->assertMatchesContract()->assertJsonPath('id', $active)->assertJsonPath('en_route_at', fn ($v) => $v !== null);
})->group('FR-026');

it('FR-026 S7-D16 the operations report carries the active assignment reference', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'on_site']);
    $this->getJson("/api/v1/operations/reports/{$id}", bearer($this->dispatcher))->assertOk()->assertJsonPath('active_assignment', null);
    $active = insertAssignment($id, $this->unitA, $this->dispatcher, 'on_site');

    $this->getJson("/api/v1/operations/reports/{$id}", bearer($this->dispatcher))->assertOk()->assertMatchesContract()
        ->assertJsonPath('active_assignment', ['id' => $active, 'field_unit' => ['id' => $this->unitA, 'name' => 'Unit A', 'unit_type' => 'شرطة'], 'mission_status' => 'on_site']);
})->group('FR-026', 'FR-023');

it('NFR-007 assignment reads need a dispatcher with report.view', function () {
    $id = insertReport($this->citizen, $this->type);
    $rep = representativeOf($this->unitA);
    foreach (['assignments', 'assignments/active', 'field-actions'] as $path) {
        $this->getJson("/api/v1/operations/reports/{$id}/{$path}", bearer($rep))->assertForbidden();
        $this->getJson("/api/v1/operations/reports/{$id}/{$path}", bearer($this->citizen))->assertForbidden();
        $this->getJson("/api/v1/operations/reports/{$id}/{$path}")->assertUnauthorized();
    }
    expect(DB::table('assignments')->count())->toBe(0);
})->group('NFR-007', 'FR-026');
