<?php

use App\Modules\Identity\Models\Role;
use App\Modules\Identity\Models\User;
use Illuminate\Broadcasting\BroadcastEvent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/*
| P13 (docs/plans/S7.md §4): the field surfaces and the assignment flow keep the reporter hidden.
| - Anonymous report: no field REST response, operations assignment response, WebSocket payload, notification,
|   audit row or simulated authority payload carries the reporter's id, name, phone or email (H1).
| - Identified report: the field unit sees the display name only (D-19), never phone, email or id; events carry no
|   reporter at all (REALTIME §2, S6-D4) and no staff name (S7-D18).
| - Dual surface (CLAUDE.md §3.7): the same flow is checked over REST and over WebSocket.
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    Storage::fake('local');
    $this->reporter = userWithRole(Role::CITIZEN, ['full_name' => 'Hidden Reporter Name', 'phone' => '+963955555555', 'email' => 'hidden.p13@example.test']);
    $this->dispatcher = userWithRole(Role::DISPATCHER, ['full_name' => 'Dispatcher Person Name']);
    $this->type = insertReportType();
    $this->unitA = newFieldUnit('Unit A');
    $this->unitB = newFieldUnit('Unit B');
    $this->repA = representativeOf($this->unitA, ['full_name' => 'Rep A Name']);
    $this->repB = representativeOf($this->unitB, ['full_name' => 'Rep B Name']);
});

/** @return list<string> */
function p13Identity(User $reporter): array
{
    return [$reporter->id, $reporter->full_name, (string) $reporter->phone, $reporter->email];
}

function p13AssertHidden(string $content, User $reporter, string $where, bool $allowName = false): void
{
    foreach (p13Identity($reporter) as $value) {
        if ($allowName && $value === $reporter->full_name) {
            continue;
        }
        expect(str_contains($content, $value))->toBeFalse("{$where} leaks a reporter identity value");
    }
    foreach (['"reporter_id"', '"phone"', '"email"', '"last_known_location"', '"file_url"', '"attachment_url"'] as $key) {
        expect(str_contains($content, $key))->toBeFalse("{$where} carries {$key}");
    }
}

/**
 * Runs the whole S7 flow over REST and returns every response body: assign, reassign, field reads,
 * transitions, a field action with an attachment, operations reads, early close of a second report.
 *
 * @return array<string, string>
 */
function p13Flow(object $test, bool $anonymous): array
{
    $bodies = [];
    $ops = bearer($test->dispatcher);
    $id = insertReport($test->reporter, $test->type, ['current_status' => 'under_review', 'is_anonymous' => $anonymous, 'description' => 'Smoke on the third floor', 'point' => [33.5, 36.3]]);
    $file = (string) Str::uuid();
    Storage::disk('local')->put("reports/{$id}/{$file}.jpg", 'JPEG');
    DB::table('report_attachments')->insert(['id' => $file, 'report_id' => $id, 'file_url' => "reports/{$id}/{$file}.jpg", 'file_type' => 'image', 'mime_type' => 'image/jpeg', 'size_bytes' => 4, 'uploaded_at' => now()]);

    $bodies['assignReport'] = $test->postJson("/api/v1/operations/reports/{$id}/assignments", ['field_unit_id' => $test->unitA], $ops)->assertCreated()->getContent();
    $a = json_decode($bodies['assignReport'], true)['assignment']['id'];
    $bodies['markEnRoute A'] = $test->postJson("/api/v1/field/assignments/{$a}/en-route", [], bearer($test->repA))->assertOk()->getContent();
    $bodies['reassignReport'] = $test->postJson("/api/v1/operations/reports/{$id}/assignments/active/reassign", ['field_unit_id' => $test->unitB, 'note' => 'Closer unit'], $ops)->assertCreated()->getContent();
    $b = json_decode($bodies['reassignReport'], true)['assignment']['id'];
    $bodies['getFieldAssignment cancelled A'] = $test->getJson("/api/v1/field/assignments/{$a}", bearer($test->repA))->assertOk()->getContent();
    $bodies['listFieldAssignments B'] = $test->getJson('/api/v1/field/assignments', bearer($test->repB))->assertOk()->getContent();
    $bodies['getFieldAssignment B'] = $test->getJson("/api/v1/field/assignments/{$b}", bearer($test->repB))->assertOk()->getContent();
    $link = json_decode($bodies['getFieldAssignment B'], true)['attachments'][0]['download_url'];
    $download = $test->get($link, bearer($test->repB))->assertOk();
    $bodies['downloadFieldReportAttachment headers'] = (string) json_encode($download->headers->all());
    $bodies['markEnRoute B'] = $test->postJson("/api/v1/field/assignments/{$b}/en-route", [], bearer($test->repB))->assertOk()->getContent();
    $bodies['markOnSite B'] = $test->postJson("/api/v1/field/assignments/{$b}/on-site", [], bearer($test->repB))->assertOk()->getContent();
    $bodies['submitFieldAction'] = $test->post("/api/v1/field/assignments/{$b}/actions", ['action_taken' => 'Fire out'], bearer($test->repB) + ['Accept' => 'application/json'])->assertCreated()->getContent();
    $bodies['listFieldActions'] = $test->getJson("/api/v1/field/assignments/{$b}/actions", bearer($test->repB))->assertOk()->getContent();
    $bodies['markMissionCompleted B'] = $test->postJson("/api/v1/field/assignments/{$b}/complete", [], bearer($test->repB))->assertOk()->getContent();
    $bodies['listReportAssignments'] = $test->getJson("/api/v1/operations/reports/{$id}/assignments", $ops)->assertOk()->getContent();
    $bodies['getActiveAssignment'] = $test->getJson("/api/v1/operations/reports/{$id}/assignments/active", $ops)->assertOk()->getContent();
    $bodies['listReportFieldActions'] = $test->getJson("/api/v1/operations/reports/{$id}/field-actions", $ops)->assertOk()->getContent();
    $bodies['errors'] = $test->postJson("/api/v1/field/assignments/{$a}/on-site", [], bearer($test->repA))->assertStatus(409)->getContent()
        .$test->getJson("/api/v1/field/assignments/{$b}", bearer($test->repA))->assertNotFound()->getContent();

    $early = insertReport($test->reporter, $test->type, ['current_status' => 'under_review', 'is_anonymous' => $anonymous]);
    $test->postJson("/api/v1/operations/reports/{$early}/assignments", ['field_unit_id' => $test->unitA], $ops)->assertCreated();
    $bodies['closeReport D-03'] = $test->postJson("/api/v1/operations/reports/{$early}/close", ['close_reason' => 'Duplicate'], $ops)->assertOk()->getContent();

    return $bodies;
}

it('P13 H1 NFR-013 no field or assignment REST response of an anonymous report carries the reporter identity', function () {
    foreach (p13Flow($this, true) as $where => $body) {
        p13AssertHidden($body, $this->reporter, $where);
    }
    expect($this->getJson('/api/v1/field/assignments', bearer($this->repA))->getContent())->not->toContain('Hidden Reporter Name');
})->group('NFR-013', 'FR-009', 'FR-031', 'FR-026');

it('P13 D-19 an identified reporter reaches the field unit as a display name only', function () {
    $bodies = p13Flow($this, false);
    // closeReport returns the dispatcher's OperationsReport, which shows an identified reporter by design (S3/S6 cases).
    unset($bodies['closeReport D-03']);

    foreach ($bodies as $where => $body) {
        p13AssertHidden($body, $this->reporter, $where, allowName: str_starts_with($where, 'getFieldAssignment'));
    }
    expect($bodies['getFieldAssignment B'])->toContain('"display_name":"Hidden Reporter Name"')
        ->and($bodies['listFieldAssignments B'])->not->toContain('Hidden Reporter Name');
})->group('NFR-013', 'D-19', 'FR-031');

it('P13 H1 S7-D18 no S7 WebSocket payload carries a reporter or staff identity, anonymous or not', function (bool $anonymous) {
    Queue::fake();
    p13Flow($this, $anonymous);

    $events = array_values(array_map(fn (array $entry) => $entry['job']->event, Queue::pushedJobs()[BroadcastEvent::class] ?? []));
    $names = array_unique(array_map(fn ($e) => $e->broadcastAs(), $events));
    expect($names)->toContain('assignment.created', 'assignment.reassigned', 'assignment.status_changed', 'field_action.created', 'report.status_changed', 'notification.created');
    $allowedChannels = ['private-operations', "private-field-unit.{$this->unitA}", "private-field-unit.{$this->unitB}",
        "private-user.{$this->reporter->id}", "private-user.{$this->repA->id}", "private-user.{$this->repB->id}"];
    foreach ($events as $event) {
        $payload = (string) json_encode($event->broadcastWith());
        p13AssertHidden($payload, $this->reporter, $event::class);
        foreach (['Dispatcher Person Name', 'Rep A Name', 'Rep B Name', $this->dispatcher->id, '"full_name"', '"assigned_by"', '"display_name"'] as $value) {
            expect(str_contains($payload, $value))->toBeFalse($event::class." carries {$value}");
        }
        foreach ($event->broadcastOn() as $channel) {
            expect($allowedChannels)->toContain($channel->name);
        }
        // Reporter channel events carry the reporter's own data only.
        if (in_array("private-user.{$this->reporter->id}", array_map(fn ($c) => $c->name, $event->broadcastOn()), true)
            && $event->broadcastAs() !== 'notification.created') {
            expect(array_keys($event->broadcastWith()['data']))->toBeIn([['report_id', 'status'], ['report_id', 'status', 'changed_at']]);
        }
    }
})->with([true, false])->group('NFR-013', 'H1', 'NFR-002');

it('P13 FR-038 assignment and mission notifications hold no reporter, staff or unit name and reach only their owners', function () {
    p13Flow($this, true);

    $rows = DB::table('notifications')->get();
    $owners = array_unique($rows->pluck('user_id')->all());
    sort($owners);
    $expected = [$this->reporter->id, $this->repA->id, $this->repB->id];
    sort($expected);
    expect($owners)->toBe($expected);
    foreach ($rows as $row) {
        $text = $row->title.' '.$row->body;
        foreach (['Hidden Reporter Name', '+963955555555', 'Dispatcher Person Name', 'Rep A Name', 'Rep B Name', 'Unit A', 'Unit B'] as $value) {
            expect(str_contains($text, $value))->toBeFalse("notification text carries {$value}");
        }
    }
    $this->getJson('/api/v1/me/notifications', bearer($this->repA))->assertOk()->assertJsonMissing(['user_id' => $this->reporter->id]);
})->group('NFR-013', 'FR-038', 'FR-011');

it('P13 H4 the assignment audit rows and the simulated authority payloads hold no reporter identity', function () {
    p13Flow($this, true);

    $audit = (string) json_encode(DB::table('audit_logs')->whereIn('action', ['report.assign', 'report.close'])->get());
    $simulated = (string) json_encode(DB::table('simulated_integration_logs')->get());
    p13AssertHidden($audit, $this->reporter, 'audit rows');
    p13AssertHidden($simulated, $this->reporter, 'simulated authority log');
    expect(str_contains($simulated, 'Smoke on the third floor'))->toBeFalse();
})->group('NFR-013', 'H4', 'FR-039');
