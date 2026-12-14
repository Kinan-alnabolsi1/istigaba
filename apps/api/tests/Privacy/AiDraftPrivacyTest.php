<?php

use App\Modules\Identity\Models\Role;
use Database\Seeders\ReportTypeSeeder;
use Illuminate\Broadcasting\BroadcastEvent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;

/*
| P14 (S8 A6, plan §3.9): AI drafts and the reports confirmed from them. T1 audio is never stored; T2 raw
| transcript, T3 source text (`input_text`) and T4 before confirmation stay with the author; only T5 (the
| confirmed description) reaches the report. No model version, confidence or expiry is ever exposed.
*/

uses(RefreshDatabase::class);

const P14_SOURCE = 'P14-SOURCE-SECRET نص المصدر';

const P14_CONFIRMED = 'P14 الوصف المؤكد';

beforeEach(function () {
    seedIdentity();
    Artisan::call('db:seed', ['--class' => ReportTypeSeeder::class, '--force' => true]);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->fire = (int) DB::table('report_types')->where('name', 'حريق')->value('id');
});

/** A draft whose source text (T3) differs from the citizen-edited description (T4 → T5). */
function p14Draft(string $userId, bool $anonymous): string
{
    return (string) DB::scalar(
        "INSERT INTO ai_extractions (user_id, input_mode, input_text, extracted_description, extracted_type_id, extracted_severity,
            extracted_location_text, is_anonymous, status, expires_at, stt_model_version, nlp_model_version)
         VALUES (?, 'voice', ?, ?, ?, 'high', 'المزة', ?, 'edited', now() + interval '168 hours', 'P14-STT@1', 'P14-NLP@1') RETURNING id",
        [$userId, P14_SOURCE, P14_CONFIRMED, (int) DB::table('report_types')->where('name', 'حريق')->value('id'), $anonymous],
    );
}

it('P14 H1 FR-017 the confirm response carries no model version, confidence, expiry or user id', function () {
    $id = p14Draft($this->citizen->id, true);

    $body = $this->postJson("/api/v1/me/ai-drafts/{$id}/confirm", ['location' => ['latitude' => 33.5, 'longitude' => 36.2]], bearer($this->citizen))
        ->assertCreated()->getContent();

    foreach (['P14-STT', 'P14-NLP', 'model_version', 'confidence', 'expires_at', 'user_id', 'reporter_id', $this->citizen->id] as $leak) {
        expect($body)->not->toContain($leak);
    }
})->group('FR-017', 'NFR-013', 'NFR-014');

it('P14 H1 FR-016 another citizen can neither read nor confirm a draft (404, nothing created)', function () {
    $id = p14Draft($this->citizen->id, false);
    $other = userWithRole(Role::CITIZEN);

    $this->getJson("/api/v1/me/ai-drafts/{$id}", bearer($other))->assertNotFound();
    $this->postJson("/api/v1/me/ai-drafts/{$id}/confirm", ['location' => ['latitude' => 33.5, 'longitude' => 36.2]], bearer($other))->assertNotFound();

    expect(DB::table('reports')->count())->toBe(0);
})->group('FR-016', 'FR-017', 'NFR-013');

it('P14 A-4 T5 the report description is the confirmed description, never the source text', function () {
    $id = p14Draft($this->citizen->id, false);

    $reportId = $this->postJson("/api/v1/me/ai-drafts/{$id}/confirm", ['location' => ['latitude' => 33.5, 'longitude' => 36.2]], bearer($this->citizen))->assertCreated()->json('report.id');

    expect(DB::table('reports')->where('id', $reportId)->value('description'))->toBe(P14_CONFIRMED)
        ->and(DB::table('reports')->where('description', 'like', '%P14-SOURCE%')->count())->toBe(0);
})->group('FR-017', 'NFR-013');

// ---- Operations projection and every non-author surface (S8 A6, Q9, PT, PC-1 P1) -----------------

/** Confirms a P14 draft over HTTP and returns the report id. */
function p14Confirm(object $test, object $citizen, bool $anonymous): string
{
    $id = p14Draft($citizen->id, $anonymous);

    return $test->postJson("/api/v1/me/ai-drafts/{$id}/confirm", ['location' => ['latitude' => 33.5, 'longitude' => 36.2]], bearer($citizen))
        ->assertCreated()->json('report.id');
}

/** No T1-T4, no model or transcription metadata, and (when anonymous) no reporter identity. */
function p14AssertClean(string $content, object $reporter, string $where, bool $identityAllowed = false): void
{
    foreach (['P14-SOURCE', 'P14-STT', 'P14-NLP', 'model_version', 'confidence', 'input_text', 'expires_at', '"user_id"', '"reporter_id"'] as $leak) {
        expect(str_contains($content, $leak))->toBeFalse("{$where} leaks {$leak}");
    }
    if (! $identityAllowed) {
        foreach ([$reporter->id, $reporter->full_name, (string) $reporter->phone, $reporter->email] as $value) {
            expect(str_contains($content, $value))->toBeFalse("{$where} leaks a reporter identity value");
        }
    }
}

it('P14 H1 NFR-013 FR-023 an anonymous AI report shows only T5 and the extracted fields on every operations surface', function () {
    Queue::fake();
    $reporter = userWithRole(Role::CITIZEN, ['full_name' => 'P14 Hidden Name', 'phone' => '+963933333333', 'email' => 'p14.hidden@example.test']);
    $ops = bearer(userWithRole(Role::DISPATCHER));
    $reportId = p14Confirm($this, $reporter, true);

    $detail = $this->getJson("/api/v1/operations/reports/{$reportId}", $ops)->assertOk()->assertMatchesContract();
    expect($detail->json('ai_extraction'))->toBe([
        'input_mode' => 'voice',
        'extracted_type' => ['id' => $this->fire, 'category' => 'الطوارئ المدنية', 'name' => 'حريق'],
        'extracted_severity' => 'high',
        'extracted_location_text' => 'المزة',
        'extracted_description' => P14_CONFIRMED,
    ])->and($detail->json('ai_extraction.extracted_description'))->toBe($detail->json('description'));

    $surfaces = [
        'getOperationsReport' => $detail->getContent(),
        'listOperationsReports' => $this->getJson('/api/v1/operations/reports', $ops)->assertOk()->getContent(),
        'getOperationsMapReports' => $this->getJson('/api/v1/operations/reports/map', $ops)->assertOk()->getContent(),
    ];
    foreach (array_values(array_map(fn (array $e) => $e['job']->event, Queue::pushedJobs()[BroadcastEvent::class] ?? [])) as $event) {
        $surfaces['ws '.$event::class] = (string) json_encode($event->broadcastWith(), JSON_UNESCAPED_UNICODE);
    }
    $surfaces['notifications'] = (string) json_encode(DB::table('notifications')->get(), JSON_UNESCAPED_UNICODE);
    expect(count($surfaces))->toBeGreaterThan(3);
    foreach ($surfaces as $where => $content) {
        p14AssertClean($content, $reporter, $where);
    }
})->group('NFR-013', 'FR-009', 'FR-023', 'FR-017');

it('P14 H1 FR-031 the assigned field unit sees T5 only, never the source text or AI metadata', function () {
    $reporter = userWithRole(Role::CITIZEN, ['full_name' => 'P14 Field Hidden', 'phone' => '+963922222222', 'email' => 'p14.field@example.test']);
    $ops = bearer(userWithRole(Role::DISPATCHER));
    $unit = newFieldUnit('P14 Unit');
    $rep = representativeOf($unit);
    $reportId = p14Confirm($this, $reporter, true);
    $this->postJson("/api/v1/operations/reports/{$reportId}/review", [], $ops)->assertOk();
    $assignment = $this->postJson("/api/v1/operations/reports/{$reportId}/assignments", ['field_unit_id' => $unit], $ops)->assertCreated()->json('assignment.id');

    $field = $this->getJson("/api/v1/field/assignments/{$assignment}", bearer($rep))->assertOk()->getContent();

    expect(json_decode($field, true)['description'] ?? null)->toBe(P14_CONFIRMED);
    p14AssertClean($field, $reporter, 'getFieldAssignment');
    p14AssertClean($this->getJson('/api/v1/field/assignments', bearer($rep))->assertOk()->getContent(), $reporter, 'listFieldAssignments');
})->group('NFR-013', 'FR-031', 'FR-017');

it('P14 an identified AI report keeps the extraction free of source text and metadata', function () {
    $reporter = userWithRole(Role::CITIZEN, ['full_name' => 'P14 Named Reporter']);
    $reportId = p14Confirm($this, $reporter, false);

    $detail = $this->getJson("/api/v1/operations/reports/{$reportId}", bearer(userWithRole(Role::DISPATCHER)))->assertOk()->assertMatchesContract();

    expect($detail->json('reporter.display_name'))->toBe('P14 Named Reporter')
        ->and(array_keys($detail->json('ai_extraction')))->toBe(['input_mode', 'extracted_type', 'extracted_severity', 'extracted_location_text', 'extracted_description']);
    p14AssertClean($detail->getContent(), $reporter, 'getOperationsReport (identified)', identityAllowed: true);
})->group('FR-023', 'FR-017');

it('P14 a manual report has no ai_extraction', function () {
    $type = $this->fire;
    $id = $this->postJson('/api/v1/me/reports', ['report_type_id' => $type, 'description' => 'Manual smoke'], bearer($this->citizen))->assertCreated()->json('id');

    $this->getJson("/api/v1/operations/reports/{$id}", bearer(userWithRole(Role::DISPATCHER)))->assertOk()->assertJsonPath('ai_extraction', null);
})->group('FR-023');
