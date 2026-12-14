<?php

use App\Modules\Identity\Models\Role;
use Database\Seeders\ReportTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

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
