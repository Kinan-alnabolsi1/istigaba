<?php

use App\Modules\Identity\Models\Role;
use Illuminate\Broadcasting\BroadcastEvent;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Testing\TestResponse;
use Tests\Contract\Concerns\ContractValidator;

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    $this->dispatcher = userWithRole(Role::DISPATCHER);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->type = insertReportType();
    $this->unit = newFieldUnit('Unit A');
    $this->rep = representativeOf($this->unit);
});

/** @return list<object> broadcast events pushed so far, in order */
function s7Events(): array
{
    return array_values(array_map(fn (array $entry) => $entry['job']->event, Queue::pushedJobs()[BroadcastEvent::class] ?? []));
}

/** @return list<object> */
function s7EventsNamed(string $name, ?string $channel = null): array
{
    return array_values(array_filter(s7Events(), fn ($e) => $e->broadcastAs() === $name
        && ($channel === null || in_array($channel, array_map(fn ($c) => $c->name, $e->broadcastOn()), true))));
}

it('NFR-002 NFR-004 every S7 event is an after-commit envelope on the broadcasts queue', function () {
    Queue::fake();
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'under_review']);
    $a = $this->postJson("/api/v1/operations/reports/{$id}/assignments", ['field_unit_id' => $this->unit], bearer($this->dispatcher))->json('assignment.id');
    $this->postJson("/api/v1/field/assignments/{$a}/en-route", [], bearer($this->rep))->assertOk();
    $this->patchJson('/api/v1/field/unit', ['availability' => 'busy'], bearer($this->rep))->assertOk();

    foreach (s7Events() as $event) {
        $envelope = $event->broadcastWith();
        expect($event)->toBeInstanceOf(ShouldDispatchAfterCommit::class)
            ->and($event->broadcastQueue())->toBe('broadcasts')
            ->and(array_keys($envelope))->toBe(['event', 'event_id', 'occurred_at', 'data'])
            ->and($envelope['event'])->toBe($event->broadcastAs());
    }
    expect(s7EventsNamed('field_unit.updated', 'private-operations'))->toHaveCount(1);
})->group('NFR-002', 'NFR-004');

it('FR-031 dual surface: the field events carry exactly the FieldAssignmentSummary the REST list returns', function () {
    Queue::fake();
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'under_review', 'severity' => 'high', 'point' => [33.5, 36.2]]);
    $this->postJson("/api/v1/operations/reports/{$id}/assignments", ['field_unit_id' => $this->unit], bearer($this->dispatcher))->assertCreated();

    $event = s7EventsNamed('assignment.created', "private-field-unit.{$this->unit}")[0];
    $data = $event->broadcastWith()['data'];
    $rest = $this->getJson('/api/v1/field/assignments', bearer($this->rep))->json('data.0');
    expect($data)->toEqual($rest);
    $wrapped = TestResponse::fromBaseResponse(new JsonResponse(['data' => [$data], 'meta' => ['page' => 1, 'per_page' => 25, 'total' => 1]]), Request::create('/api/v1/field/assignments', 'GET'));
    ContractValidator::assert($wrapped, '/field/assignments');
})->group('FR-031', 'NFR-002');

it('FR-026 S7-D18 the operations assignment event equals the REST Assignment without assigned_by', function () {
    Queue::fake();
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'under_review']);
    $rest = $this->postJson("/api/v1/operations/reports/{$id}/assignments", ['field_unit_id' => $this->unit], bearer($this->dispatcher))->json('assignment');

    $data = s7EventsNamed('assignment.created', 'private-operations')[0]->broadcastWith()['data'];
    unset($rest['assigned_by']);
    expect($data)->toEqual($rest);
})->group('FR-026', 'NFR-002');

it('FR-032 assignment.status_changed reaches operations and the unit, report.status_changed the unit too', function () {
    Queue::fake();
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'on_site']);
    $a = insertAssignment($id, $this->unit, $this->dispatcher, 'on_site');

    $this->postJson("/api/v1/field/assignments/{$a}/complete", [], bearer($this->rep))->assertOk();

    $changed = s7EventsNamed('assignment.status_changed')[0];
    expect(array_map(fn ($c) => $c->name, $changed->broadcastOn()))->toBe(['private-operations', "private-field-unit.{$this->unit}"])
        ->and($changed->broadcastWith()['data'])->toMatchArray(['assignment_id' => $a, 'report_id' => $id, 'mission_status' => 'mission_completed', 'report_status' => 'mission_completed']);
    $field = s7EventsNamed('report.status_changed', "private-field-unit.{$this->unit}")[0];
    expect(array_keys($field->broadcastWith()['data']))->toBe(['report_id', 'assignment_id', 'status', 'previous_status', 'changed_at']);
})->group('FR-032', 'NFR-002');

it('NFR-004 a rolled-back assignment broadcasts nothing', function () {
    Queue::fake();
    DB::unprepared(<<<'SQL'
        CREATE FUNCTION s7_refuse_audit_rt() RETURNS trigger AS $$
        BEGIN RAISE EXCEPTION 'audit store unavailable'; END $$ LANGUAGE plpgsql;
        CREATE TRIGGER s7_refuse_audit_rt BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION s7_refuse_audit_rt();
        SQL);
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'under_review']);

    $this->postJson("/api/v1/operations/reports/{$id}/assignments", ['field_unit_id' => $this->unit], bearer($this->dispatcher))->assertStatus(500);

    expect(s7Events())->toBe([]);
})->group('NFR-004', 'H4');
