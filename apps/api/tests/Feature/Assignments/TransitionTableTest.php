<?php

use App\Modules\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/*
| S7 exit criterion (docs/plans/SLICES.md): the transition table of STATE_TRANSITIONS.md §1.1 (rows 1–8) and
| the mission lifecycle of §2 are tested in full: every operation against every state, the allowed ones
| succeed with the documented target, every other one is a 409 with the documented code and changes nothing.
*/

uses(RefreshDatabase::class);

const S7_REPORT_STATES = ['received', 'under_review', 'assigned', 'en_route', 'on_site', 'mission_completed', 'closed'];

const S7_MISSION_STATES = ['assigned', 'en_route', 'on_site', 'mission_completed', 'cancelled'];

beforeEach(function () {
    seedIdentity();
    $this->dispatcher = userWithRole(Role::DISPATCHER);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->type = insertReportType();
    $this->unit = newFieldUnit('Unit A');
    $this->otherUnit = newFieldUnit('Unit B');
    $this->rep = representativeOf($this->unit);
});

/** A consistent report in `$status`; states that imply an active mission get one on unit A. */
function s7Seed(object $test, string $status): string
{
    $id = insertReport($test->citizen, $test->type, ['current_status' => $status]);
    if (in_array($status, ['assigned', 'en_route', 'on_site', 'mission_completed'], true)) {
        insertAssignment($id, $test->unit, $test->dispatcher, $status);
    }

    return $id;
}

/** Report operations of rows 1, 2, 6, 7, 8: [method, path suffix, body, success status, target]. */
function s7ReportOperation(object $test, string $op): array
{
    return match ($op) {
        'startReportReview' => ['/review', [], 200],
        'assignReport' => ['/assignments', ['field_unit_id' => $test->unit], 201],
        'reassignReport' => ['/assignments/active/reassign', ['field_unit_id' => $test->otherUnit], 201],
        'closeReport' => ['/close', ['close_reason' => 'Done'], 200],
    };
}

/** Expected outcome per report state: [http status, target status or error code]. */
const S7_REPORT_TABLE = [
    'startReportReview' => [
        'received' => [200, 'under_review'], 'under_review' => [200, 'under_review'],
        'assigned' => [409, 'invalid_state_transition'], 'en_route' => [409, 'invalid_state_transition'], 'on_site' => [409, 'invalid_state_transition'],
        'mission_completed' => [409, 'invalid_state_transition'], 'closed' => [409, 'invalid_state_transition'],
    ],
    'assignReport' => [
        'received' => [409, 'invalid_state_transition'], 'under_review' => [201, 'assigned'],
        'assigned' => [409, 'active_assignment_exists'], 'en_route' => [409, 'active_assignment_exists'], 'on_site' => [409, 'active_assignment_exists'],
        'mission_completed' => [409, 'active_assignment_exists'], 'closed' => [409, 'invalid_state_transition'],
    ],
    'reassignReport' => [
        'received' => [409, 'invalid_state_transition'], 'under_review' => [409, 'invalid_state_transition'],
        'assigned' => [201, 'assigned'], 'en_route' => [201, 'assigned'], 'on_site' => [201, 'assigned'],
        'mission_completed' => [409, 'invalid_state_transition'], 'closed' => [409, 'invalid_state_transition'],
    ],
    'closeReport' => [
        'received' => [200, 'closed'], 'under_review' => [200, 'closed'], 'assigned' => [200, 'closed'], 'en_route' => [200, 'closed'],
        'on_site' => [200, 'closed'], 'mission_completed' => [200, 'closed'], 'closed' => [409, 'report_already_closed'],
    ],
];

it('STATE_TRANSITIONS rows 1, 2, 6, 7, 8: every dispatcher operation against every report state', function (string $op, string $state) {
    [$expectedStatus, $expected] = S7_REPORT_TABLE[$op][$state];
    [$suffix, $body] = s7ReportOperation($this, $op);
    $id = s7Seed($this, $state);
    $assignmentsBefore = DB::table('assignments')->orderBy('id')->get()->toArray();

    $response = $this->postJson("/api/v1/operations/reports/{$id}{$suffix}", $body, bearer($this->dispatcher))
        ->assertStatus($expectedStatus)->assertMatchesContract();

    $now = DB::table('reports')->where('id', $id)->value('current_status');
    if ($expectedStatus >= 400) {
        expect($response->json('code'))->toBe($expected)
            ->and($now)->toBe($state)
            ->and(DB::table('assignments')->orderBy('id')->get()->toArray())->toEqual($assignmentsBefore);
    } else {
        expect($now)->toBe($expected)
            ->and(DB::table('assignments')->where('report_id', $id)->where('mission_status', '<>', 'cancelled')->count())->toBeLessThanOrEqual(1);
    }
})->with(array_keys(S7_REPORT_TABLE))->with(S7_REPORT_STATES)->group('FR-023', 'FR-026', 'FR-028', 'D-01', 'D-03');

/** Mission operations of rows 3–5: path => [the only allowed predecessor, target]. */
const S7_MISSION_TABLE = [
    'en-route' => ['assigned', 'en_route'],
    'on-site' => ['en_route', 'on_site'],
    'complete' => ['on_site', 'mission_completed'],
];

it('STATE_TRANSITIONS rows 3–5 and §2: every mission operation against every mission state', function (string $path, string $state) {
    [$from, $to] = S7_MISSION_TABLE[$path];
    $reportState = $state === 'cancelled' ? 'assigned' : $state;
    $id = insertReport($this->citizen, $this->type, ['current_status' => $reportState]);
    $a = insertAssignment($id, $this->unit, $this->dispatcher, $state);

    $response = $this->postJson("/api/v1/field/assignments/{$a}/{$path}", [], bearer($this->rep))->assertMatchesContract();

    if ($state === $from) {
        $response->assertOk();
        expect(DB::table('assignments')->where('id', $a)->value('mission_status'))->toBe($to)
            ->and(DB::table('reports')->where('id', $id)->value('current_status'))->toBe($to);
    } else {
        $response->assertStatus(409)->assertJsonPath('code', $state === 'cancelled' ? 'assignment_not_active' : 'invalid_state_transition');
        expect(DB::table('assignments')->where('id', $a)->value('mission_status'))->toBe($state)
            ->and(DB::table('reports')->where('id', $id)->value('current_status'))->toBe($reportState);
    }
})->with(array_keys(S7_MISSION_TABLE))->with(S7_MISSION_STATES)->group('FR-032', 'D-01', 'D-03');

it('STATE_TRANSITIONS §2.3 the report and mission lifecycles stay in step along a full mission with a reassignment', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'received']);
    $url = "/api/v1/operations/reports/{$id}";
    $this->postJson("{$url}/review", [], bearer($this->dispatcher))->assertOk();
    $a = $this->postJson("{$url}/assignments", ['field_unit_id' => $this->unit], bearer($this->dispatcher))->assertCreated()->json('assignment.id');
    $this->postJson("/api/v1/field/assignments/{$a}/en-route", [], bearer($this->rep))->assertOk();
    $b = $this->postJson("{$url}/assignments/active/reassign", ['field_unit_id' => $this->otherUnit], bearer($this->dispatcher))->assertCreated()->json('assignment.id');
    $this->postJson("/api/v1/field/assignments/{$a}/on-site", [], bearer($this->rep))->assertStatus(409)->assertJsonPath('code', 'assignment_not_active');
    $repB = representativeOf($this->otherUnit);
    foreach (['en-route', 'on-site', 'complete'] as $step) {
        $this->postJson("/api/v1/field/assignments/{$b}/{$step}", [], bearer($repB))->assertOk();
    }
    $this->postJson("{$url}/close", ['close_reason' => 'Resolved'], bearer($this->dispatcher))->assertOk();

    expect(DB::table('report_timeline')->where('report_id', $id)->orderBy('id')->pluck('status')->all())
        ->toBe(['received', 'under_review', 'assigned', 'en_route', 'assigned', 'en_route', 'on_site', 'mission_completed', 'closed'])
        ->and(DB::table('assignments')->where('id', $a)->value('mission_status'))->toBe('cancelled')
        ->and(DB::table('assignments')->where('id', $b)->value('mission_status'))->toBe('mission_completed');
})->group('FR-026', 'FR-032', 'FR-028', 'D-01');
