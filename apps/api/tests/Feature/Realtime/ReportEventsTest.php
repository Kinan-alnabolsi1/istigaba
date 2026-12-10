<?php

use App\Modules\Identity\Models\Role;
use App\Modules\Notifications\Events\NotificationCreated;
use App\Modules\Operations\Events\OperationsReportCreated;
use App\Modules\Operations\Events\ReporterReportStatusChanged;
use App\Modules\Operations\Events\ReportStatusChanged;
use App\Modules\Reporting\Enums\SeededReportType;
use Illuminate\Broadcasting\BroadcastEvent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

/*
| S6-D1, S6-D7 (REALTIME_EVENTS §1, §3): events leave on the `broadcasts` queue only after commit, with the
| envelope {event, event_id, occurred_at, data}, on the documented channel.
*/

beforeEach(function () {
    seedIdentity();
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->dispatcher = userWithRole(Role::DISPATCHER);
    $this->type = insertReportType();
});

/** @return list<object> the broadcast events pushed to the `broadcasts` queue, in order */
function s6Broadcasts(): array
{
    $pushed = Queue::pushedJobs()[BroadcastEvent::class] ?? [];

    return array_values(array_map(
        fn (array $entry) => $entry['job']->event,
        array_filter($pushed, fn (array $entry) => $entry['queue'] === 'broadcasts'),
    ));
}

it('NFR-002 NFR-004 FR-019 a manual report is broadcast as report.created on private-operations', function () {
    Queue::fake();

    $id = $this->postJson('/api/v1/me/reports', ['report_type_id' => $this->type, 'description' => 'Smoke', 'location' => ['latitude' => 33.5, 'longitude' => 36.3]], bearer($this->citizen))
        ->assertCreated()->json('id');

    $events = s6Broadcasts();
    expect($events)->toHaveCount(1)->and($events[0])->toBeInstanceOf(OperationsReportCreated::class);
    $payload = $events[0]->broadcastWith();
    expect(array_keys($payload))->toBe(['event', 'event_id', 'occurred_at', 'data'])
        ->and($payload['event'])->toBe('report.created')
        ->and(Str::isUuid($payload['event_id']))->toBeTrue()
        ->and($payload['data'])->toMatchArray(['id' => $id, 'source' => 'manual', 'status' => 'received', 'location' => ['latitude' => 33.5, 'longitude' => 36.3]])
        ->and($events[0]->broadcastAs())->toBe('report.created')
        ->and(array_map(fn ($c) => $c->name, $events[0]->broadcastOn()))->toBe(['private-operations']);
})->group('NFR-002', 'NFR-004', 'FR-019', 'FR-007');

it('FR-006 NFR-002 an SOS report is broadcast as report.created with its critical severity and score', function () {
    Queue::fake();
    insertReportType(SeededReportType::Sos->value, SeededReportType::Sos->category(), SeededReportType::Sos->authority());

    $this->postJson('/api/v1/me/reports/sos', ['location' => ['latitude' => 33.51, 'longitude' => 36.27]], bearer($this->citizen) + ['Idempotency-Key' => (string) Str::uuid()])
        ->assertCreated();

    $data = s6Broadcasts()[0]->broadcastWith()['data'];
    expect($data)->toMatchArray(['source' => 'sos', 'severity' => 'critical', 'priority_score' => 495.0]);
})->group('FR-006', 'NFR-002');

it('NFR-002 a failed creation broadcasts nothing', function () {
    Queue::fake();
    DB::unprepared(<<<'SQL'
        CREATE FUNCTION s6_refuse_timeline() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'timeline down'; END $$ LANGUAGE plpgsql;
        CREATE TRIGGER s6_refuse_timeline BEFORE INSERT ON report_timeline FOR EACH ROW EXECUTE FUNCTION s6_refuse_timeline();
        SQL);

    $this->postJson('/api/v1/me/reports', ['report_type_id' => $this->type, 'description' => 'Smoke'], bearer($this->citizen))->assertStatus(500);

    expect(s6Broadcasts())->toBe([]);
})->group('NFR-002');

it('NFR-002 FR-010 FR-011 starting a review broadcasts to operations, to the reporter and the notification', function () {
    Queue::fake();
    $id = insertReport($this->citizen, $this->type, ['point' => [33.5, 36.3], 'severity' => 'high']);

    $this->postJson("/api/v1/operations/reports/{$id}/review", [], bearer($this->dispatcher))->assertOk();

    $events = s6Broadcasts();
    $byClass = collect($events)->keyBy(fn ($e) => $e::class);
    expect($byClass->keys()->sort()->values()->all())->toBe([NotificationCreated::class, ReportStatusChanged::class, ReporterReportStatusChanged::class]);

    $ops = $byClass[ReportStatusChanged::class];
    expect(array_map(fn ($c) => $c->name, $ops->broadcastOn()))->toBe(['private-operations'])
        ->and(array_keys($ops->broadcastWith()['data']))->toBe(['report_id', 'status', 'previous_status', 'changed_at', 'changed_by_role', 'severity', 'location'])
        ->and($ops->broadcastWith()['data'])->toMatchArray(['report_id' => $id, 'status' => 'under_review', 'previous_status' => 'received', 'changed_by_role' => 'Dispatcher', 'severity' => 'high']);

    $reporter = $byClass[ReporterReportStatusChanged::class];
    expect(array_map(fn ($c) => $c->name, $reporter->broadcastOn()))->toBe(["private-user.{$this->citizen->id}"])
        ->and(array_keys($reporter->broadcastWith()['data']))->toBe(['report_id', 'status', 'changed_at']);

    $notification = $byClass[NotificationCreated::class];
    expect(array_map(fn ($c) => $c->name, $notification->broadcastOn()))->toBe(["private-user.{$this->citizen->id}"])
        ->and($notification->broadcastAs())->toBe('notification.created')
        ->and($notification->broadcastWith()['data'])->toMatchArray(['type' => 'status_update', 'report_id' => $id, 'is_read' => false]);
})->group('NFR-002', 'FR-010', 'FR-011', 'FR-038');
