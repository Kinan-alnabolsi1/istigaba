<?php

use App\Modules\Assignments\Events\FieldAssignmentCreated;
use App\Modules\Assignments\Events\OperationsAssignmentCreated;
use App\Modules\Assignments\Events\ReporterAssignmentCreated;
use App\Modules\Audit\Models\AuditLog;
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
    $this->dispatcher = userWithRole(Role::DISPATCHER, ['full_name' => 'Layla Haddad']);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->type = insertReportType('نشاط مشبوه', 'البلاغات الأمنية', 'الشرطة');
    $this->unit = newFieldUnit('Bab Touma Police 4', 'شرطة');
    $this->rep = representativeOf($this->unit);
});

function s7Assign(object $test, string $reportId, mixed $unitId, array $extra = [])
{
    return $test->postJson("/api/v1/operations/reports/{$reportId}/assignments", ['field_unit_id' => $unitId] + $extra, bearer($test->dispatcher));
}

it('FR-026 assigns a report under review: 201, assignment, report assigned and a timeline row', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'under_review']);

    $response = s7Assign($this, $id, $this->unit)->assertCreated()->assertMatchesContract();

    expect($response->json('report_status'))->toBe('assigned')
        ->and($response->json('cancelled_assignment'))->toBeNull()
        ->and($response->json('assignment'))->toMatchArray([
            'report_id' => $id, 'mission_status' => 'assigned', 'is_active' => true,
            'field_unit' => ['id' => $this->unit, 'name' => 'Bab Touma Police 4', 'unit_type' => 'شرطة'],
            'assigned_by' => ['id' => $this->dispatcher->id, 'full_name' => 'Layla Haddad'],
        ]);
    expect(DB::table('reports')->where('id', $id)->value('current_status'))->toBe('assigned')
        ->and(DB::table('assignments')->where('report_id', $id)->count())->toBe(1);
    $row = DB::table('report_timeline')->where('report_id', $id)->orderByDesc('id')->first();
    expect($row->status)->toBe('assigned')->and($row->changed_by)->toBe($this->dispatcher->id);
})->group('FR-026');

it('FR-026 NFR-010 H4 assigning writes one report.assign audit row', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'under_review']);

    $assignmentId = s7Assign($this, $id, $this->unit)->assertCreated()->json('assignment.id');

    $row = AuditLog::query()->sole();
    expect($row->action)->toBe('report.assign')->and($row->actor_id)->toBe($this->dispatcher->id)
        ->and($row->entity_type)->toBe('report')->and($row->entity_id)->toBe($id)
        ->and($row->old_value)->toBeNull()
        ->and($row->new_value)->toBe(['assignment_id' => $assignmentId, 'field_unit_id' => $this->unit]);
})->group('FR-026', 'NFR-010', 'H4');

it('FR-038 FR-026 notifies the reporter and every active representative of the unit, also for anonymous reports', function (bool $anonymous) {
    $second = representativeOf($this->unit);
    representativeOf($this->unit, ['is_active' => false]);
    representativeOf(newFieldUnit('Other unit'));
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'under_review', 'is_anonymous' => $anonymous]);

    s7Assign($this, $id, $this->unit)->assertCreated();

    $rows = DB::table('notifications')->orderBy('created_at')->get();
    expect($rows->pluck('user_id')->sort()->values()->all())->toBe(collect([$this->citizen->id, $this->rep->id, $second->id])->sort()->values()->all())
        ->and($rows->pluck('type')->unique()->all())->toBe(['assignment'])
        ->and($rows->pluck('report_id')->unique()->all())->toBe([$id]);
    expect(DB::table('notifications')->where('user_id', $this->citizen->id)->value('title'))->toBe(trans('notifications.assignment.reporter_assigned.title', [], 'ar'))
        ->and(DB::table('notifications')->where('user_id', $this->rep->id)->value('title'))->toBe(trans('notifications.assignment.unit_new_mission.title', [], 'ar'));
})->with([false, true])->group('FR-038', 'FR-026', 'FR-011');

it('FR-026 broadcasts report and assignment events to operations, the unit and the reporter', function () {
    Event::fake([ReportStatusChanged::class, ReporterReportStatusChanged::class, OperationsAssignmentCreated::class, FieldAssignmentCreated::class, ReporterAssignmentCreated::class, NotificationCreated::class]);
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'under_review']);

    s7Assign($this, $id, $this->unit)->assertCreated();

    Event::assertDispatched(ReportStatusChanged::class, fn (ReportStatusChanged $e) => $e->broadcastWith()['data']['status'] === 'assigned');
    Event::assertDispatched(ReporterReportStatusChanged::class);
    Event::assertDispatched(OperationsAssignmentCreated::class);
    Event::assertDispatched(FieldAssignmentCreated::class, fn (FieldAssignmentCreated $e) => $e->broadcastOn()[0]->name === 'private-field-unit.'.$this->unit);
    Event::assertDispatched(ReporterAssignmentCreated::class, fn (ReporterAssignmentCreated $e) => $e->broadcastWith()['data'] === ['report_id' => $id, 'status' => 'assigned']);
})->group('FR-026', 'NFR-002', 'NFR-004');

it('FR-026 S7-D3 a report that already has an assignment is 409 active_assignment_exists', function (string $status) {
    $id = insertReport($this->citizen, $this->type, ['current_status' => $status]);
    insertAssignment($id, $this->unit, $this->dispatcher, $status === 'assigned' ? 'assigned' : $status);

    s7Assign($this, $id, $this->unit)->assertStatus(409)->assertMatchesContract()->assertJsonPath('code', 'active_assignment_exists');

    expect(DB::table('assignments')->where('report_id', $id)->count())->toBe(1);
})->with(['assigned', 'en_route', 'on_site', 'mission_completed'])->group('FR-026');

it('FR-026 S7-D3 received and closed reports are 409 invalid_state_transition', function (string $status) {
    $id = insertReport($this->citizen, $this->type, ['current_status' => $status]);

    s7Assign($this, $id, $this->unit)->assertStatus(409)->assertMatchesContract()->assertJsonPath('code', 'invalid_state_transition');

    expect(DB::table('assignments')->count())->toBe(0)
        ->and(DB::table('reports')->where('id', $id)->value('current_status'))->toBe($status);
})->with(['received', 'closed'])->group('FR-026');

it('FR-026 an unknown report or unit is 404', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'under_review']);

    s7Assign($this, (string) Str::uuid(), $this->unit)->assertNotFound()->assertMatchesContract();
    s7Assign($this, 'not-a-uuid', $this->unit)->assertNotFound();
    s7Assign($this, $id, 999999)->assertNotFound()->assertMatchesContract();

    expect(DB::table('reports')->where('id', $id)->value('current_status'))->toBe('under_review');
})->group('FR-026');

it('FR-026 the body needs a positive integer field_unit_id and nothing else', function (array $body, string $field) {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'under_review']);

    $this->postJson("/api/v1/operations/reports/{$id}/assignments", $body, bearer($this->dispatcher))
        ->assertStatus(422)->assertMatchesContract()->assertJsonValidationErrors($field);
})->with([
    'missing' => [[], 'field_unit_id'],
    'zero' => [['field_unit_id' => 0], 'field_unit_id'],
    'text' => [['field_unit_id' => 'police'], 'field_unit_id'],
    'extra' => [['field_unit_id' => 1, 'note' => 'x'], 'note'],
])->group('FR-026');

it('FR-026 D-21 any existing unit may be assigned and its availability never changes', function () {
    DB::table('field_units')->where('id', $this->unit)->update(['availability' => 'offline']);
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'under_review']);

    s7Assign($this, $id, $this->unit)->assertCreated();

    expect(DB::table('field_units')->where('id', $this->unit)->value('availability'))->toBe('offline');
})->group('FR-026', 'FR-021');

it('FR-026 a collision on the partial unique index is 409 concurrent_assignment and stores nothing', function () {
    // A rival transaction "wins" between the application check and the insert: simulated with a trigger.
    $rivalUnit = newFieldUnit('Rival unit');
    DB::unprepared(<<<SQL
        CREATE FUNCTION s7_rival_assignment() RETURNS trigger AS \$\$
        BEGIN
            IF pg_trigger_depth() = 1 THEN
                INSERT INTO assignments (report_id, field_unit_id, assigned_by) VALUES (NEW.report_id, {$rivalUnit}, NEW.assigned_by);
            END IF;
            RETURN NEW;
        END \$\$ LANGUAGE plpgsql;
        CREATE TRIGGER s7_rival_assignment BEFORE INSERT ON assignments FOR EACH ROW EXECUTE FUNCTION s7_rival_assignment();
        SQL);
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'under_review']);

    s7Assign($this, $id, $this->unit)->assertStatus(409)->assertMatchesContract()->assertJsonPath('code', 'concurrent_assignment');

    expect(DB::table('assignments')->count())->toBe(0)
        ->and(DB::table('reports')->where('id', $id)->value('current_status'))->toBe('under_review')
        ->and(DB::table('notifications')->count())->toBe(0)
        ->and(AuditLog::query()->count())->toBe(0);
})->group('FR-026', 'NFR-010');

it('H4 FR-026 when the audit write fails nothing is assigned, notified or broadcast', function () {
    Event::fake([OperationsAssignmentCreated::class, NotificationCreated::class, ReportStatusChanged::class]);
    DB::unprepared(<<<'SQL'
        CREATE FUNCTION s7_refuse_assign_audit() RETURNS trigger AS $$
        BEGIN
            IF NEW.action = 'report.assign' THEN RAISE EXCEPTION 'audit store unavailable'; END IF;
            RETURN NEW;
        END $$ LANGUAGE plpgsql;
        CREATE TRIGGER s7_refuse_assign_audit BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION s7_refuse_assign_audit();
        SQL);
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'under_review']);

    s7Assign($this, $id, $this->unit)->assertStatus(500)->assertMatchesContract();

    expect(DB::table('assignments')->count())->toBe(0)
        ->and(DB::table('reports')->where('id', $id)->value('current_status'))->toBe('under_review')
        ->and(DB::table('notifications')->count())->toBe(0)
        ->and(DB::table('simulated_integration_logs')->count())->toBe(0);
    Event::assertNotDispatched(OperationsAssignmentCreated::class);
    Event::assertNotDispatched(NotificationCreated::class);
})->group('H4', 'FR-026', 'NFR-010');

it('NFR-007 only a dispatcher with report.assign may assign', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'under_review']);
    $body = ['field_unit_id' => $this->unit];

    $this->postJson("/api/v1/operations/reports/{$id}/assignments", $body, bearer($this->rep))->assertForbidden();
    $this->postJson("/api/v1/operations/reports/{$id}/assignments", $body, bearer($this->citizen))->assertForbidden();
    $this->postJson("/api/v1/operations/reports/{$id}/assignments", $body, bearer(userWithRole(Role::SYSTEM_ADMINISTRATOR)))->assertForbidden();
    $this->postJson("/api/v1/operations/reports/{$id}/assignments", $body)->assertUnauthorized();
    DB::table('role_permissions')->where('role_id', roleIdOf(Role::DISPATCHER))
        ->where('permission_id', DB::table('permissions')->where('code', 'report.assign')->value('id'))->delete();
    $this->postJson("/api/v1/operations/reports/{$id}/assignments", $body, bearer($this->dispatcher))->assertForbidden();
})->group('NFR-007', 'FR-026');
