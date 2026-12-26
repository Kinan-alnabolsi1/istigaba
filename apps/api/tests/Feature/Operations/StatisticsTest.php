<?php

use App\Modules\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

const DASH_URI = '/api/v1/operations/statistics/overview';
const HEAT_URI = '/api/v1/operations/statistics/heatmap';

beforeEach(function () {
    seedIdentity();
    $this->dispatcher = userWithRole(Role::DISPATCHER);
    $this->headers = bearer($this->dispatcher);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->type = insertReportType();
});

it('FR-029 counts each report once and uses the earliest actual departure across reassignments', function () {
    $start = now()->startOfSecond()->subHour()->utc();
    $data = ['created_at' => $start, 'administrative_area' => 'A'];
    $first = insertReport($this->citizen, $this->type, $data + ['severity' => 'high']);
    $other = insertReport($this->citizen, $this->type, $data + ['source' => 'ai_bot']);
    insertReport($this->citizen, $this->type, $data);
    insertReport($this->citizen, $this->type, ['administrative_area' => 'B'] + $data);
    insertReport($this->citizen, insertReportType('Other', 'B'), $data);
    insertReport($this->citizen, $this->type, ['created_at' => $start->copy()->addSecond()] + $data);
    $u = newFieldUnit('Old', 'Test');
    $v = newFieldUnit('New', 'Test');
    insertAssignment($first, $u, $this->dispatcher, 'cancelled', ['assigned_at' => $start, 'en_route_at' => $start->copy()->addSeconds(30), 'cancelled_at' => $start->copy()->addMinute()]);
    insertAssignment($first, $v, $this->dispatcher, 'en_route', ['assigned_at' => $start->copy()->addMinute(), 'en_route_at' => $start->copy()->addSeconds(120)]);
    insertAssignment($other, $u, $this->dispatcher, 'en_route', ['assigned_at' => $start, 'en_route_at' => $start->copy()->addSeconds(60)]);
    $query = http_build_query(['from' => $start->toIso8601ZuluString(), 'to' => $start->toIso8601ZuluString(), 'administrative_area' => 'A', 'category' => 'الطوارئ المدنية']);
    $this->getJson(DASH_URI.'?'.$query, $this->headers)->assertOk()->assertMatchesContract()
        ->assertJsonPath('total_reports', 3)->assertJsonPath('avg_response_time_seconds', 45)
        ->assertJsonPath('confirmation_rate', null)->assertJsonPath('by_category.الطوارئ المدنية', 3)
        ->assertJsonPath('by_severity.unclassified', 2)->assertJsonPath('by_source.manual', 2)
        ->assertJsonPath('by_status.received', 3);
})->group('FR-029');

it('FR-029 distinguishes missing measurements and empty objects from zeros', function () {
    $this->getJson(DASH_URI, $this->headers)->assertOk()->assertMatchesContract()->assertJsonPath('total_reports', 0)
        ->assertJsonPath('avg_response_time_seconds', null)->assertSee('"by_category":{}', false);
    $this->getJson(HEAT_URI, $this->headers)->assertOk()->assertMatchesContract()->assertExactJson(['cell_size_m' => 500, 'cells' => []]);
})->group('FR-029');

it('FR-029 NFR-013 returns only bucket centres with counts, excludes missing points and filters the same cohort', function () {
    foreach ([[33.500111, 36.300111], [33.500112, 36.300112], [33.6, 36.4], null] as $pt) {
        insertReport($this->citizen, $this->type, ['point' => $pt, 'administrative_area' => 'A', 'is_anonymous' => true]);
    }
    insertReport($this->citizen, $this->type, ['point' => [33.5, 36.3]]);
    $r = $this->getJson(HEAT_URI.'?cell_size_m=1000&administrative_area=A', $this->headers)->assertOk()->assertMatchesContract()->assertJsonPath('cell_size_m', 1000);
    expect(array_column($r->json('cells'), 'count'))->toEqualCanonicalizing([1, 2]);
    expect($r->content())->not->toContain('33.500111', '36.300111', $this->citizen->id);
})->group('FR-029', 'NFR-013');

it('FR-029 NFR-011 rejects malformed filters', function (string $path) {
    $this->getJson($path, $this->headers)->assertBadRequest()->assertMatchesContract();
})->with([DASH_URI.'?from=2026-02-30T00:00:00Z', HEAT_URI.'?cell_size_m=99', DASH_URI.'?category=A&category=B', HEAT_URI.'?from=2026-12-12T10:00:00Z&to=2026-10-12T10:00:00Z', DASH_URI.'?cell_size_m=500'])->group('FR-029', 'NFR-011');

it('FR-029 FR-030 NFR-007 requires the correct dispatcher permission', function (string $path, string $permission) {
    $this->getJson($path)->assertUnauthorized()->assertMatchesContract();
    $this->getJson($path, bearer($this->citizen))->assertForbidden()->assertMatchesContract();
    DB::table('role_permissions')->where('role_id', roleIdOf(Role::DISPATCHER))->where('permission_id', DB::table('permissions')->where('code', $permission)->value('id'))->delete();
    $this->getJson($path, $this->headers)->assertForbidden()->assertMatchesContract();
})->with([[DASH_URI, 'statistics.view'], [HEAT_URI, 'statistics.view'], ['/api/v1/operations/exports?format=pdf&dataset=reports', 'report.export']])->group('FR-029', 'FR-030', 'NFR-007');
