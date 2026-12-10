<?php

use App\Modules\Identity\Models\Role;
use App\Modules\Identity\Models\User;
use App\Modules\Notifications\Events\NotificationCreated;
use App\Modules\Operations\Events\OperationsReportCreated;
use App\Modules\Operations\Events\ReporterReportStatusChanged;
use Illuminate\Broadcasting\BroadcastEvent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;

/*
| P11 (docs/plans/S6.md §3, SLICES S6 exit criterion "privacy suite covers WebSocket + notifications").
| REALTIME_EVENTS §2: every event payload is identity-free. For an anonymous report no event carries the
| reporter's id, name, phone, email or location; the reporter's id appears only as the name of the reporter's
| own channel. For an identified report the operations events carry no name or phone either (S6-D4). Staff
| identity never reaches the reporter's channel.
*/

uses(RefreshDatabase::class);

/** @return list<object> every broadcast event pushed during the test */
function p11Events(): array
{
    return array_values(array_map(fn (array $entry) => $entry['job']->event, Queue::pushedJobs()[BroadcastEvent::class] ?? []));
}

/** @return list<string> channel names of an event */
function p11Channels(object $event): array
{
    return array_map(fn ($channel) => $channel->name, $event->broadcastOn());
}

/** @return list<string> */
function p11Identity(User $reporter): array
{
    return [$reporter->full_name, (string) $reporter->phone, $reporter->email];
}

beforeEach(function () {
    seedIdentity();
    $this->reporter = userWithRole(Role::CITIZEN, ['full_name' => 'Secret Reporter Name', 'phone' => '+963944444444', 'email' => 'secret.p11@example.test']);
    $this->dispatcher = userWithRole(Role::DISPATCHER, ['full_name' => 'Staff Person Name']);
    $this->type = insertReportType();
});

it('P11 H1 NFR-013 no WebSocket payload of an anonymous report carries the reporter identity', function () {
    Queue::fake();
    $auth = bearer($this->dispatcher);
    $id = $this->postJson('/api/v1/me/reports', ['report_type_id' => $this->type, 'description' => 'Smoke near the bakery', 'is_anonymous' => true, 'location' => ['latitude' => 33.5, 'longitude' => 36.3]], bearer($this->reporter))
        ->assertCreated()->json('id');
    $this->postJson("/api/v1/operations/reports/{$id}/review", [], $auth)->assertOk();
    $this->patchJson("/api/v1/operations/reports/{$id}", ['severity' => 'high'], $auth)->assertOk();
    $this->postJson("/api/v1/operations/reports/{$id}/close", ['close_reason' => 'Resolved'], $auth)->assertOk();

    $events = p11Events();
    expect(count($events))->toBe(1 + 3 + 1 + 3);
    foreach ($events as $event) {
        $payload = (string) json_encode($event->broadcastWith());
        foreach ([...p11Identity($this->reporter), $this->reporter->id] as $value) {
            expect(str_contains($payload, $value))->toBeFalse($event::class.' payload leaks a reporter identity value');
        }
        foreach (['"reporter_id"', '"user_id"', '"sender_id"', '"full_name"', '"phone"', '"email"', '"last_known_location"', '"file_url"'] as $key) {
            expect(str_contains($payload, $key))->toBeFalse($event::class." payload carries {$key}");
        }
        // The reporter's id may only name the reporter's own channel.
        foreach (p11Channels($event) as $channel) {
            expect($channel === 'private-operations' || $channel === "private-user.{$this->reporter->id}")->toBeTrue("unexpected channel {$channel}");
        }
        // Serialized for the queue, the event holds no name, phone or email either.
        foreach (p11Identity($this->reporter) as $value) {
            expect(str_contains(serialize($event), $value))->toBeFalse($event::class.' serialized job leaks identity');
        }
    }

    $created = collect($events)->first(fn ($e) => $e instanceof OperationsReportCreated);
    expect($created->broadcastWith()['data']['reporter'])->toBe(['is_anonymous' => true, 'display_name' => 'Anonymous Reporter']);
})->group('NFR-013', 'FR-009', 'NFR-002');

it('P11 H6 S6-D4 report.created of an identified report carries no name or phone either', function () {
    Queue::fake();

    $this->postJson('/api/v1/me/reports', ['report_type_id' => $this->type, 'description' => 'Smoke'], bearer($this->reporter))->assertCreated();

    $event = p11Events()[0];
    $payload = (string) json_encode($event->broadcastWith());
    expect($event->broadcastWith()['data']['reporter'])->toBe(['is_anonymous' => false]);
    foreach ([...p11Identity($this->reporter), $this->reporter->id] as $value) {
        expect(str_contains($payload, $value))->toBeFalse();
    }
})->group('NFR-013', 'NFR-002');

it('P11 FR-038 the reporter channel receives no staff identity and only the reporter\'s own report', function () {
    Queue::fake();
    $id = insertReport($this->reporter, $this->type, ['is_anonymous' => true]);
    $other = userWithRole(Role::CITIZEN);
    insertReport($other, $this->type);

    $this->postJson("/api/v1/operations/reports/{$id}/review", [], bearer($this->dispatcher))->assertOk();
    $this->postJson("/api/v1/operations/reports/{$id}/close", ['close_reason' => 'Resolved'], bearer($this->dispatcher))->assertOk();

    $toReporter = array_filter(p11Events(), fn ($e) => p11Channels($e) === ["private-user.{$this->reporter->id}"]);
    expect($toReporter)->toHaveCount(4);
    foreach ($toReporter as $event) {
        expect($event)->toBeInstanceOf($event instanceof NotificationCreated ? NotificationCreated::class : ReporterReportStatusChanged::class);
        $payload = (string) json_encode($event->broadcastWith());
        expect(str_contains($payload, 'Staff Person Name'))->toBeFalse()
            ->and(str_contains($payload, $this->dispatcher->id))->toBeFalse()
            ->and(str_contains($payload, 'changed_by'))->toBeFalse();
    }
    foreach (p11Events() as $event) {
        expect(in_array("private-user.{$other->id}", p11Channels($event), true))->toBeFalse();
    }
})->group('FR-038', 'NFR-013', 'FR-011');
