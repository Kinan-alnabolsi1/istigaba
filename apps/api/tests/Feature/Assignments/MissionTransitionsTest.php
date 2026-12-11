<?php

use App\Modules\Assignments\Events\AssignmentStatusChanged;
use App\Modules\Assignments\Events\FieldReportStatusChanged;
use App\Modules\Identity\Models\Role;
use App\Modules\Notifications\Events\NotificationCreated;
use App\Modules\Operations\Events\ReporterReportStatusChanged;
use App\Modules\Operations\Events\ReportStatusChanged;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    $this->dispatcher = userWithRole(Role::DISPATCHER);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->type = insertReportType();
    $this->unit = newFieldUnit();
    $this->rep = representativeOf($this->unit);
});

const S7_STEPS = [
    'en-route' => ['assigned', 'en_route', 'en_route_at'],
    'on-site' => ['en_route', 'on_site', 'on_site_at'],
    'complete' => ['on_site', 'mission_completed', 'completed_at'],
];

function s7Step(object $test, string $assignmentId, string $path, ?object $as = null)
{
    return $test->postJson("/api/v1/field/assignments/{$assignmentId}/{$path}", [], bearer($as ?? $test->rep));
}

it('FR-032 each step moves the mission and the report together, with a timeline row by the representative', function (string $path) {
    [$from, $to, $column] = S7_STEPS[$path];
    $id = insertReport($this->citizen, $this->type, ['current_status' => $from]);
    $a = insertAssignment($id, $this->unit, $this->dispatcher, $from);

    $response = s7Step($this, $a, $path)->assertOk()->assertMatchesContract();

    expect($response->json('report_status'))->toBe($to)
        ->and($response->json('assignment'))->toMatchArray(['id' => $a, 'report_id' => $id, 'mission_status' => $to])
        ->and($response->json('assignment.report.status'))->toBe($to);
    $row = DB::table('assignments')->where('id', $a)->first();
    expect($row->mission_status)->toBe($to)->and($row->{$column})->not->toBeNull()
        ->and(DB::table('reports')->where('id', $id)->value('current_status'))->toBe($to);
    $timeline = DB::table('report_timeline')->where('report_id', $id)->orderByDesc('id')->first();
    expect($timeline->status)->toBe($to)->and($timeline->changed_by)->toBe($this->rep->id)->and($timeline->note)->toBeNull();
})->with(array_keys(S7_STEPS))->group('FR-032');

it('FR-032 FR-038 every step notifies the reporter, also when anonymous', function (string $path, bool $anonymous) {
    [$from, $to] = S7_STEPS[$path];
    $id = insertReport($this->citizen, $this->type, ['current_status' => $from, 'is_anonymous' => $anonymous]);
    $a = insertAssignment($id, $this->unit, $this->dispatcher, $from);

    s7Step($this, $a, $path)->assertOk();

    $row = DB::table('notifications')->sole();
    expect($row->user_id)->toBe($this->citizen->id)->and($row->type)->toBe('status_update')->and($row->report_id)->toBe($id)
        ->and($row->title)->toBe(trans("notifications.status_update.{$to}.title", [], 'ar'));
})->with(array_keys(S7_STEPS))->with([false, true])->group('FR-032', 'FR-038');

it('FR-032 NFR-002 every step broadcasts to operations, the unit and the reporter after commit', function () {
    Event::fake([ReportStatusChanged::class, ReporterReportStatusChanged::class, AssignmentStatusChanged::class, FieldReportStatusChanged::class, NotificationCreated::class]);
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'assigned']);
    $a = insertAssignment($id, $this->unit, $this->dispatcher, 'assigned');

    s7Step($this, $a, 'en-route')->assertOk();

    Event::assertDispatched(ReportStatusChanged::class, fn ($e) => $e->broadcastWith()['data']['changed_by_role'] === 'Field Unit Representative');
    Event::assertDispatched(ReporterReportStatusChanged::class, fn ($e) => $e->broadcastWith()['data']['status'] === 'en_route');
    Event::assertDispatched(AssignmentStatusChanged::class, fn ($e) => $e->broadcastWith()['data'] === [
        'assignment_id' => $a, 'report_id' => $id, 'mission_status' => 'en_route',
        'stage_at' => $e->broadcastWith()['data']['stage_at'], 'report_status' => 'en_route',
    ]);
    Event::assertDispatched(FieldReportStatusChanged::class, fn ($e) => $e->broadcastWith()['data']['previous_status'] === 'assigned');
})->group('FR-032', 'NFR-002');

it('FR-032 a wrong step or a repeat is 409 invalid_state_transition and changes nothing', function (string $current, string $path) {
    $id = insertReport($this->citizen, $this->type, ['current_status' => $current]);
    $a = insertAssignment($id, $this->unit, $this->dispatcher, $current);

    s7Step($this, $a, $path)->assertStatus(409)->assertMatchesContract()->assertJsonPath('code', 'invalid_state_transition');

    expect(DB::table('assignments')->where('id', $a)->value('mission_status'))->toBe($current)
        ->and(DB::table('notifications')->count())->toBe(0);
})->with([
    'skip to on site' => ['assigned', 'on-site'],
    'skip to complete' => ['assigned', 'complete'],
    'repeat en route' => ['en_route', 'en-route'],
    'back from on site' => ['on_site', 'en-route'],
    'repeat on site' => ['on_site', 'on-site'],
    'repeat complete' => ['mission_completed', 'complete'],
    'after completion' => ['mission_completed', 'en-route'],
])->group('FR-032');

it('FR-032 D-01 D-03 a cancelled mission is 409 assignment_not_active', function (string $path) {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'closed']);
    $a = insertAssignment($id, $this->unit, $this->dispatcher, 'cancelled');

    s7Step($this, $a, $path)->assertStatus(409)->assertMatchesContract()->assertJsonPath('code', 'assignment_not_active');
})->with(array_keys(S7_STEPS))->group('FR-032', 'D-01', 'D-03');

it('FR-031 NFR-007 another unit\'s assignment is 404; a representative without a unit is 403', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'assigned']);
    $a = insertAssignment($id, $this->unit, $this->dispatcher, 'assigned');

    s7Step($this, $a, 'en-route', representativeOf(newFieldUnit('Other')))->assertNotFound()->assertMatchesContract();
    s7Step($this, (string) Str::uuid(), 'en-route')->assertNotFound();
    s7Step($this, 'nope', 'en-route')->assertNotFound();
    s7Step($this, $a, 'en-route', userWithRole('Field Unit Representative', ['field_unit_id' => null]))
        ->assertForbidden()->assertMatchesContract()->assertJsonPath('code', 'forbidden');
    $this->postJson("/api/v1/field/assignments/{$a}/en-route", [], bearer($this->dispatcher))->assertForbidden();
    $this->postJson("/api/v1/field/assignments/{$a}/en-route")->assertUnauthorized();

    expect(DB::table('assignments')->where('id', $a)->value('mission_status'))->toBe('assigned');
})->group('FR-031', 'NFR-007');

it('FR-032 another representative of the same unit may move the mission', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'assigned']);
    $a = insertAssignment($id, $this->unit, $this->dispatcher, 'assigned');

    s7Step($this, $a, 'en-route', representativeOf($this->unit))->assertOk();
})->group('FR-032');
