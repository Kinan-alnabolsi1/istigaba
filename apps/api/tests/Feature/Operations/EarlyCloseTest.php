<?php

use App\Modules\Assignments\Events\AssignmentStatusChanged;
use App\Modules\Assignments\Events\FieldReportStatusChanged;
use App\Modules\Audit\Models\AuditLog;
use App\Modules\Identity\Models\Role;
use App\Modules\Notifications\Events\NotificationCreated;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    $this->dispatcher = userWithRole(Role::DISPATCHER);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->type = insertReportType();
    $this->unit = newFieldUnit();
    $this->rep = representativeOf($this->unit);
});

function s7EarlyClose(object $test, string $id)
{
    return $test->postJson("/api/v1/operations/reports/{$id}/close", ['close_reason' => 'Duplicate'], bearer($test->dispatcher));
}

it('FR-028 D-03 closing early cancels the active assignment and tells the unit', function (string $status) {
    Event::fake([AssignmentStatusChanged::class, FieldReportStatusChanged::class, NotificationCreated::class]);
    $id = insertReport($this->citizen, $this->type, ['current_status' => $status]);
    $a = insertAssignment($id, $this->unit, $this->dispatcher, $status);

    s7EarlyClose($this, $id)->assertOk()->assertMatchesContract()->assertJsonPath('active_assignment', null);

    $row = DB::table('assignments')->where('id', $a)->first();
    expect($row->mission_status)->toBe('cancelled')->and($row->cancelled_at)->not->toBeNull();
    $unitNote = DB::table('notifications')->where('user_id', $this->rep->id)->sole();
    expect($unitNote->type)->toBe('assignment')->and($unitNote->report_id)->toBe($id)
        ->and($unitNote->body)->toBe(trans('notifications.assignment.unit_mission_closed.body', [], 'ar'));
    Event::assertDispatched(AssignmentStatusChanged::class, function (AssignmentStatusChanged $e) use ($a) {
        $data = $e->broadcastWith()['data'];

        return $data['assignment_id'] === $a && $data['mission_status'] === 'cancelled' && $data['report_status'] === 'closed'
            && array_map(fn ($c) => $c->name, $e->broadcastOn()) === ['private-operations', 'private-field-unit.'.$this->unit];
    });
    Event::assertDispatched(FieldReportStatusChanged::class, fn ($e) => $e->broadcastWith()['data']['status'] === 'closed');
})->with(['assigned', 'en_route', 'on_site'])->group('FR-028', 'D-03', 'FR-011');

it('FR-028 D-03 the close audit row names the cancelled assignment', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'en_route']);
    $a = insertAssignment($id, $this->unit, $this->dispatcher, 'en_route');

    s7EarlyClose($this, $id)->assertOk();

    expect(AuditLog::query()->sole()->new_value)->toBe(['status' => 'closed', 'cancelled_assignment_id' => $a]);
})->group('FR-028', 'D-03', 'NFR-010');

it('FR-028 D-03 a mission_completed assignment stays as it is when the report is closed', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'mission_completed']);
    $a = insertAssignment($id, $this->unit, $this->dispatcher, 'mission_completed');

    s7EarlyClose($this, $id)->assertOk();

    expect(DB::table('assignments')->where('id', $a)->value('mission_status'))->toBe('mission_completed')
        ->and(DB::table('notifications')->where('user_id', $this->rep->id)->count())->toBe(0)
        ->and(AuditLog::query()->sole()->new_value)->toBe(['status' => 'closed']);
})->group('FR-028', 'D-03');

it('H4 D-03 a failed close audit write leaves the assignment active', function () {
    DB::unprepared(<<<'SQL'
        CREATE FUNCTION s7_refuse_close_audit() RETURNS trigger AS $$
        BEGIN
            IF NEW.action = 'report.close' THEN RAISE EXCEPTION 'audit store unavailable'; END IF;
            RETURN NEW;
        END $$ LANGUAGE plpgsql;
        CREATE TRIGGER s7_refuse_close_audit BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION s7_refuse_close_audit();
        SQL);
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'on_site']);
    $a = insertAssignment($id, $this->unit, $this->dispatcher, 'on_site');

    s7EarlyClose($this, $id)->assertStatus(500);

    expect(DB::table('assignments')->where('id', $a)->value('mission_status'))->toBe('on_site')
        ->and(DB::table('notifications')->count())->toBe(0);
})->group('H4', 'D-03', 'FR-028');
