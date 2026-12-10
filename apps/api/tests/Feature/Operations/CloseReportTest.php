<?php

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
    $this->type = insertReportType();
});

function s6Close(object $test, string $id, mixed $reason)
{
    return $test->postJson("/api/v1/operations/reports/{$id}/close", ['close_reason' => $reason], bearer($test->dispatcher));
}

it('FR-028 closes a report from every open state with the reason, closer and a timeline row', function (string $status) {
    $id = insertReport($this->citizen, $this->type, ['current_status' => $status]);

    $response = s6Close($this, $id, '  Duplicate of #4F2A9C11.  ')->assertOk()->assertMatchesContract();

    expect($response->json())->toMatchArray(['status' => 'closed', 'close_reason' => 'Duplicate of #4F2A9C11.'])
        ->and($response->json('closed_by'))->toBe(['id' => $this->dispatcher->id, 'full_name' => 'Layla Haddad'])
        ->and($response->json('closed_at'))->not->toBeNull()
        ->and($response->json('timeline'))->toHaveCount(2)
        ->and($response->json('timeline.1'))->toMatchArray(['status' => 'closed', 'changed_by_role' => 'Dispatcher']);
    expect(DB::table('reports')->where('id', $id)->value('closed_by'))->toBe($this->dispatcher->id);
})->with(['received', 'under_review', 'assigned', 'en_route', 'on_site', 'mission_completed'])->group('FR-028');

it('FR-028 closing a closed report is 409 report_already_closed and changes nothing', function () {
    $id = insertReport($this->citizen, $this->type);
    s6Close($this, $id, 'Resolved')->assertOk();

    s6Close($this, $id, 'Again')->assertStatus(409)->assertMatchesContract()->assertJsonPath('code', 'report_already_closed');

    expect(DB::table('reports')->where('id', $id)->value('close_reason'))->toBe('Resolved')
        ->and(AuditLog::query()->count())->toBe(1)
        ->and(DB::table('notifications')->count())->toBe(1);
})->group('FR-028');

it('FR-028 the reason is mandatory, non-blank and at most 1000 characters', function (mixed $reason) {
    $id = insertReport($this->citizen, $this->type);

    s6Close($this, $id, $reason)->assertStatus(422)->assertMatchesContract()->assertJsonValidationErrors('close_reason');

    expect(DB::table('reports')->where('id', $id)->value('current_status'))->toBe('received');
})->with(['missing' => null, 'empty' => '', 'blank' => "  \n ", 'too long' => str_repeat('س', 1001), 'not a string' => 5])->group('FR-028');

it('FR-028 a reason of exactly 1000 characters is accepted; unknown fields are 422', function () {
    $id = insertReport($this->citizen, $this->type);
    $this->postJson("/api/v1/operations/reports/{$id}/close", ['close_reason' => 'x', 'severity' => 'low'], bearer($this->dispatcher))
        ->assertStatus(422)->assertJsonValidationErrors('severity');

    s6Close($this, $id, str_repeat('س', 1000))->assertOk();
})->group('FR-028');

it('NFR-010 H4 closing writes one report.close audit row with the reason', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'under_review']);

    s6Close($this, $id, 'False report')->assertOk();

    $row = AuditLog::query()->sole();
    expect($row->action)->toBe('report.close')->and($row->actor_id)->toBe($this->dispatcher->id)
        ->and($row->entity_type)->toBe('report')->and($row->entity_id)->toBe($id)
        ->and($row->reason)->toBe('False report')
        ->and($row->old_value)->toBe(['status' => 'under_review'])
        ->and($row->new_value)->toBe(['status' => 'closed']);
})->group('NFR-010', 'FR-028', 'H4');

it('FR-038 D-26 the reporter gets a closure notification carrying the reason, also when anonymous', function (bool $anonymous) {
    Event::fake([NotificationCreated::class, ReportStatusChanged::class, ReporterReportStatusChanged::class]);
    $id = insertReport($this->citizen, $this->type, ['is_anonymous' => $anonymous]);

    s6Close($this, $id, 'Resolved on site')->assertOk();

    $row = DB::table('notifications')->sole();
    expect($row->user_id)->toBe($this->citizen->id)->and($row->type)->toBe('closure')->and($row->report_id)->toBe($id)
        ->and($row->title)->toBe(trans('notifications.closure.title', [], 'ar'))->and($row->body)->toBe('Resolved on site');
    Event::assertDispatched(NotificationCreated::class);
    Event::assertDispatched(ReportStatusChanged::class, fn (ReportStatusChanged $e) => $e->broadcastWith()['data']['status'] === 'closed');
    Event::assertDispatched(ReporterReportStatusChanged::class, fn (ReporterReportStatusChanged $e) => $e->broadcastWith()['data']['status'] === 'closed');
})->with([false, true])->group('FR-038', 'FR-011', 'FR-028');

it('H4 FR-028 when the audit write fails nothing is closed, notified or broadcast', function () {
    Event::fake([NotificationCreated::class, ReportStatusChanged::class, ReporterReportStatusChanged::class]);
    DB::unprepared(<<<'SQL'
        CREATE FUNCTION s6_refuse_close_audit() RETURNS trigger AS $$
        BEGIN
            IF NEW.action = 'report.close' THEN RAISE EXCEPTION 'audit store unavailable'; END IF;
            RETURN NEW;
        END $$ LANGUAGE plpgsql;
        CREATE TRIGGER s6_refuse_close_audit BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION s6_refuse_close_audit();
        SQL);
    $id = insertReport($this->citizen, $this->type);

    s6Close($this, $id, 'Resolved')->assertStatus(500)->assertMatchesContract();

    expect(DB::table('reports')->where('id', $id)->value('current_status'))->toBe('received')
        ->and(DB::table('report_timeline')->where('report_id', $id)->count())->toBe(1)
        ->and(DB::table('notifications')->count())->toBe(0);
    Event::assertNotDispatched(NotificationCreated::class);
    Event::assertNotDispatched(ReportStatusChanged::class);
})->group('H4', 'FR-028', 'NFR-010');

it('FR-028 an unknown report is 404', function () {
    s6Close($this, (string) Str::uuid(), 'Resolved')->assertNotFound()->assertMatchesContract();
})->group('FR-028');

it('NFR-007 only a dispatcher with report.close may close', function () {
    $id = insertReport($this->citizen, $this->type);
    $this->postJson("/api/v1/operations/reports/{$id}/close", ['close_reason' => 'x'], bearer($this->citizen))->assertForbidden();
    $this->postJson("/api/v1/operations/reports/{$id}/close", ['close_reason' => 'x'], bearer(userWithRole(Role::SYSTEM_ADMINISTRATOR)))->assertForbidden();
    $this->postJson("/api/v1/operations/reports/{$id}/close", ['close_reason' => 'x'])->assertUnauthorized();
})->group('NFR-007', 'FR-028');
