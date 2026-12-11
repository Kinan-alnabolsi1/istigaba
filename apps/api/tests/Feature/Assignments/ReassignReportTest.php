<?php

use App\Modules\Assignments\Events\FieldAssignmentCancelled;
use App\Modules\Assignments\Events\FieldAssignmentReassigned;
use App\Modules\Assignments\Events\OperationsAssignmentReassigned;
use App\Modules\Assignments\Events\ReporterAssignmentReassigned;
use App\Modules\Audit\Models\AuditLog;
use App\Modules\Identity\Models\Role;
use App\Modules\Notifications\Events\NotificationCreated;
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
    $this->oldUnit = newFieldUnit('Mazzeh Fire Unit 1', 'دفاع مدني');
    $this->newUnit = newFieldUnit('Mazzeh Fire Unit 3', 'دفاع مدني');
    $this->oldRep = representativeOf($this->oldUnit);
    $this->newRep = representativeOf($this->newUnit);
});

/** A report in `$status` with its active assignment A on the old unit. @return array{0: string, 1: string} */
function s7Assigned(object $test, string $status = 'en_route', array $report = []): array
{
    $id = insertReport($test->citizen, $test->type, $report + ['current_status' => $status]);

    return [$id, insertAssignment($id, $test->oldUnit, $test->dispatcher, $status)];
}

function s7Reassign(object $test, string $reportId, mixed $unitId, array $extra = [])
{
    return $test->postJson("/api/v1/operations/reports/{$reportId}/assignments/active/reassign", ['field_unit_id' => $unitId] + $extra, bearer($test->dispatcher));
}

it('FR-026 D-01 reassigns from assigned, en_route and on_site: A cancelled, B active, report back to assigned', function (string $status) {
    [$id, $a] = s7Assigned($this, $status);

    $response = s7Reassign($this, $id, $this->newUnit, ['note' => '  Unit 1 broke down  '])->assertCreated()->assertMatchesContract();

    expect($response->json('report_status'))->toBe('assigned')
        ->and($response->json('cancelled_assignment'))->toMatchArray(['id' => $a, 'mission_status' => 'cancelled', 'is_active' => false])
        ->and($response->json('cancelled_assignment.cancelled_at'))->not->toBeNull()
        ->and($response->json('assignment'))->toMatchArray(['mission_status' => 'assigned', 'is_active' => true])
        ->and($response->json('assignment.field_unit.id'))->toBe($this->newUnit);
    expect(DB::table('assignments')->where('report_id', $id)->where('mission_status', '<>', 'cancelled')->count())->toBe(1)
        ->and(DB::table('assignments')->where('id', $a)->value('mission_status'))->toBe('cancelled')
        ->and(DB::table('reports')->where('id', $id)->value('current_status'))->toBe('assigned');
    $row = DB::table('report_timeline')->where('report_id', $id)->orderByDesc('id')->first();
    expect($row->status)->toBe('assigned')->and($row->note)->toBe('Unit 1 broke down')->and($row->changed_by)->toBe($this->dispatcher->id);
})->with(['assigned', 'en_route', 'on_site'])->group('FR-026', 'D-01');

it('FR-026 NFR-010 the reassignment audit row holds A, B and the note as reason', function () {
    [$id, $a] = s7Assigned($this, 'on_site');

    $b = s7Reassign($this, $id, $this->newUnit, ['note' => 'Closer unit'])->assertCreated()->json('assignment.id');

    $row = AuditLog::query()->sole();
    expect($row->action)->toBe('report.assign')->and($row->reason)->toBe('Closer unit')
        ->and($row->old_value)->toBe(['assignment_id' => $a, 'field_unit_id' => $this->oldUnit, 'mission_status' => 'on_site'])
        ->and($row->new_value)->toBe(['assignment_id' => $b, 'field_unit_id' => $this->newUnit]);
})->group('FR-026', 'NFR-010', 'H4');

it('FR-026 a blank note is stored as none', function () {
    [$id] = s7Assigned($this, 'assigned');

    s7Reassign($this, $id, $this->newUnit, ['note' => '   '])->assertCreated();

    expect(DB::table('report_timeline')->where('report_id', $id)->orderByDesc('id')->value('note'))->toBeNull()
        ->and(AuditLog::query()->sole()->reason)->toBeNull();
})->group('FR-026');

it('FR-026 FR-038 notifies the reporter, the old unit (cancelled, reassigned) and the new unit (new mission)', function () {
    [$id] = s7Assigned($this, 'en_route', ['is_anonymous' => true]);

    s7Reassign($this, $id, $this->newUnit)->assertCreated();

    $title = fn (string $user) => DB::table('notifications')->where('user_id', $user)->value('title');
    $body = fn (string $user) => DB::table('notifications')->where('user_id', $user)->value('body');
    expect(DB::table('notifications')->count())->toBe(3)
        ->and($title($this->citizen->id))->toBe(trans('notifications.assignment.reporter_reassigned.title', [], 'ar'))
        ->and($body($this->oldRep->id))->toBe(trans('notifications.assignment.unit_mission_reassigned.body', [], 'ar'))
        ->and($title($this->newRep->id))->toBe(trans('notifications.assignment.unit_new_mission.title', [], 'ar'))
        ->and(DB::table('notifications')->pluck('type')->unique()->all())->toBe(['assignment']);
})->group('FR-026', 'FR-038', 'D-22b');

it('FR-026 broadcasts assignment.reassigned to operations, both units and the reporter', function () {
    Event::fake([OperationsAssignmentReassigned::class, FieldAssignmentCancelled::class, FieldAssignmentReassigned::class, ReporterAssignmentReassigned::class, ReportStatusChanged::class, NotificationCreated::class]);
    [$id, $a] = s7Assigned($this, 'on_site');

    s7Reassign($this, $id, $this->newUnit)->assertCreated();

    Event::assertDispatched(OperationsAssignmentReassigned::class, fn ($e) => $e->broadcastWith()['data']['cancelled_assignment']['id'] === $a);
    Event::assertDispatched(FieldAssignmentCancelled::class, fn ($e) => $e->broadcastOn()[0]->name === 'private-field-unit.'.$this->oldUnit
        && $e->broadcastWith()['data']['mission_status'] === 'cancelled' && $e->broadcastWith()['data']['assignment_id'] === $a);
    Event::assertDispatched(FieldAssignmentReassigned::class, fn ($e) => $e->broadcastOn()[0]->name === 'private-field-unit.'.$this->newUnit);
    Event::assertDispatched(ReporterAssignmentReassigned::class);
    Event::assertDispatched(ReportStatusChanged::class, fn ($e) => $e->broadcastWith()['data']['previous_status'] === 'on_site');
})->group('FR-026', 'NFR-002');

it('FR-026 the same unit is 409 same_unit and A stays active', function () {
    [$id, $a] = s7Assigned($this);

    s7Reassign($this, $id, $this->oldUnit)->assertStatus(409)->assertMatchesContract()->assertJsonPath('code', 'same_unit');

    expect(DB::table('assignments')->where('id', $a)->value('mission_status'))->toBe('en_route');
})->group('FR-026');

it('FR-026 D-01 reassignment outside assigned/en_route/on_site is 409 invalid_state_transition', function (string $status) {
    $id = insertReport($this->citizen, $this->type, ['current_status' => $status]);
    if ($status === 'mission_completed') {
        insertAssignment($id, $this->oldUnit, $this->dispatcher, 'mission_completed');
    }

    s7Reassign($this, $id, $this->newUnit)->assertStatus(409)->assertMatchesContract()->assertJsonPath('code', 'invalid_state_transition');
})->with(['received', 'under_review', 'mission_completed', 'closed'])->group('FR-026', 'D-01');

it('FR-026 unknown report or unit is 404; the note is bounded at 1000 characters', function () {
    [$id] = s7Assigned($this);

    s7Reassign($this, (string) Str::uuid(), $this->newUnit)->assertNotFound()->assertMatchesContract();
    s7Reassign($this, $id, 999999)->assertNotFound()->assertMatchesContract();
    s7Reassign($this, $id, $this->newUnit, ['note' => str_repeat('س', 1001)])->assertStatus(422)->assertMatchesContract()->assertJsonValidationErrors('note');
    s7Reassign($this, $id, $this->newUnit, ['reason' => 'x'])->assertStatus(422)->assertJsonValidationErrors('reason');
    s7Reassign($this, $id, $this->newUnit, ['note' => str_repeat('س', 1000)])->assertCreated();
})->group('FR-026');

it('H4 D-01 when the audit write fails A stays active and B is not created', function () {
    DB::unprepared(<<<'SQL'
        CREATE FUNCTION s7_refuse_reassign_audit() RETURNS trigger AS $$
        BEGIN
            IF NEW.action = 'report.assign' THEN RAISE EXCEPTION 'audit store unavailable'; END IF;
            RETURN NEW;
        END $$ LANGUAGE plpgsql;
        CREATE TRIGGER s7_refuse_reassign_audit BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION s7_refuse_reassign_audit();
        SQL);
    [$id, $a] = s7Assigned($this, 'on_site');

    s7Reassign($this, $id, $this->newUnit)->assertStatus(500);

    expect(DB::table('assignments')->count())->toBe(1)
        ->and(DB::table('assignments')->where('id', $a)->value('mission_status'))->toBe('on_site')
        ->and(DB::table('reports')->where('id', $id)->value('current_status'))->toBe('on_site')
        ->and(DB::table('notifications')->count())->toBe(0);
})->group('H4', 'FR-026', 'D-01');

it('NFR-007 only a dispatcher with report.assign may reassign', function () {
    [$id] = s7Assigned($this);
    $url = "/api/v1/operations/reports/{$id}/assignments/active/reassign";

    $this->postJson($url, ['field_unit_id' => $this->newUnit], bearer($this->oldRep))->assertForbidden();
    $this->postJson($url, ['field_unit_id' => $this->newUnit], bearer(userWithRole(Role::SYSTEM_ADMINISTRATOR)))->assertForbidden();
    $this->postJson($url, ['field_unit_id' => $this->newUnit])->assertUnauthorized();
})->group('NFR-007', 'FR-026');
