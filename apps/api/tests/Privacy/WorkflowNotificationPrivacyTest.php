<?php

use App\Modules\Identity\Models\Role;
use App\Modules\Identity\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/*
| P12 (docs/plans/S6.md §3): the S6 dispatcher workflow and the notification centre.
| - review, edit and close responses (success and error bodies) carry no reporter identity for an anonymous report;
| - the reporter's notifications reach that reporter only, anonymous or not (FR-038), and their text holds neither
|   the reporter's identity nor a staff name;
| - the report.edit / report.close audit rows hold no reporter identity.
*/

uses(RefreshDatabase::class);

/** @return list<string> the identity values of the reporter that must never leak */
function p12Identity(User $reporter): array
{
    return [$reporter->id, $reporter->full_name, (string) $reporter->phone, $reporter->email];
}

function p12AssertNoIdentity(string $text, User $reporter, string $where): void
{
    foreach (p12Identity($reporter) as $value) {
        expect(str_contains($text, $value))->toBeFalse("{$where} leaks a reporter identity value");
    }
    // `full_name` is allowed only inside StaffRef (closed_by, timeline changed_by); the values above cover the reporter.
    foreach (['"reporter_id"', '"user_id"', '"phone"', '"email"', '"last_known_location"'] as $key) {
        expect(str_contains($text, $key))->toBeFalse("{$where} carries {$key}");
    }
}

beforeEach(function () {
    seedIdentity();
    $this->reporter = userWithRole(Role::CITIZEN, ['full_name' => 'Secret Reporter Name', 'phone' => '+963933333333', 'email' => 'secret.p12@example.test']);
    $this->dispatcher = userWithRole(Role::DISPATCHER, ['full_name' => 'Staff Person Name']);
    $this->type = insertReportType();
    $this->report = insertReport($this->reporter, $this->type, ['is_anonymous' => true]);
});

it('P12 H1 NFR-013 review, edit and close responses of an anonymous report carry no reporter identity', function () {
    $auth = bearer($this->dispatcher);
    $responses = [
        'review' => $this->postJson("/api/v1/operations/reports/{$this->report}/review", [], $auth)->assertOk(),
        'edit' => $this->patchJson("/api/v1/operations/reports/{$this->report}", ['severity' => 'high', 'description' => 'Updated text'], $auth)->assertOk(),
        'edit 422' => $this->patchJson("/api/v1/operations/reports/{$this->report}", ['reporter_id' => $this->reporter->id], $auth)->assertStatus(422),
        'close' => $this->postJson("/api/v1/operations/reports/{$this->report}/close", ['close_reason' => 'Duplicate'], $auth)->assertOk(),
        'close 409' => $this->postJson("/api/v1/operations/reports/{$this->report}/close", ['close_reason' => 'Again'], $auth)->assertStatus(409),
        'edit 409' => $this->patchJson("/api/v1/operations/reports/{$this->report}", ['severity' => 'low'], $auth)->assertStatus(409),
        'review 409' => $this->postJson("/api/v1/operations/reports/{$this->report}/review", [], $auth)->assertStatus(409),
    ];

    foreach ($responses as $where => $response) {
        $body = (string) $response->getContent();
        // The 422 echoes the rejected field name, never its value.
        if ($where === 'edit 422') {
            expect(str_contains($body, $this->reporter->id))->toBeFalse();

            continue;
        }
        p12AssertNoIdentity($body, $this->reporter, $where);
    }
    expect($responses['close']->json('reporter'))->toBe(['is_anonymous' => true, 'display_name' => 'Anonymous Reporter']);
})->group('NFR-013', 'FR-009', 'FR-023', 'FR-024', 'FR-028');

it('P12 FR-038 the anonymous reporter is notified and nobody else is; the text has no identity or staff name', function () {
    $other = userWithRole(Role::CITIZEN);
    $auth = bearer($this->dispatcher);
    $this->postJson("/api/v1/operations/reports/{$this->report}/review", [], $auth)->assertOk();
    $this->postJson("/api/v1/operations/reports/{$this->report}/close", ['close_reason' => 'Resolved by the civil defence'], $auth)->assertOk();

    expect(DB::table('notifications')->distinct()->pluck('user_id')->all())->toBe([$this->reporter->id]);

    $mine = $this->getJson('/api/v1/me/notifications', bearer($this->reporter))->assertOk()->assertMatchesContract();
    expect(array_column($mine->json('data'), 'type'))->toBe(['closure', 'status_update']);
    $text = (string) $mine->getContent();
    p12AssertNoIdentity($text, $this->reporter, 'notification list');
    expect(str_contains($text, 'Staff Person Name'))->toBeFalse()->and(str_contains($text, $this->dispatcher->id))->toBeFalse();

    $this->getJson('/api/v1/me/notifications', bearer($other))->assertOk()->assertJsonPath('meta.total', 0);
    $this->getJson('/api/v1/me/notifications', bearer($this->dispatcher))->assertOk()->assertJsonPath('meta.total', 0);
    $id = $mine->json('data.0.id');
    $this->postJson("/api/v1/me/notifications/{$id}/read", [], bearer($other))->assertNotFound();
    $this->postJson("/api/v1/me/notifications/{$id}/read", [], bearer($this->dispatcher))->assertNotFound();
})->group('FR-038', 'FR-011', 'NFR-013');

it('P12 H1 the report.edit and report.close audit rows hold no reporter identity', function () {
    $auth = bearer($this->dispatcher);
    $this->patchJson("/api/v1/operations/reports/{$this->report}", ['severity' => 'critical', 'location_text' => 'Near the square'], $auth)->assertOk();
    $this->postJson("/api/v1/operations/reports/{$this->report}/close", ['close_reason' => 'Resolved'], $auth)->assertOk();

    $rows = DB::table('audit_logs')->whereIn('action', ['report.edit', 'report.close'])->get();
    expect($rows)->toHaveCount(2);
    p12AssertNoIdentity((string) json_encode($rows->all()), $this->reporter, 'audit rows');
})->group('NFR-013', 'NFR-010', 'H4');
