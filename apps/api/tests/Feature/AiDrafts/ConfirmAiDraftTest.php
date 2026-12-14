<?php

use App\Modules\Identity\Models\Role;
use App\Modules\Reporting\Events\ReportCreated;
use App\Support\Priority\PriorityMatrix;
use Database\Seeders\ReportTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Testing\TestResponse;

/*
| S8 A6: confirmAiDraft (FR-017, FR-009, NFR-011; plan §3.2 confirm, §3.7 Q7, §3.8 L-5, R-READ, R-WRITE).
| Every response is validated against docs/api/openapi.yaml.
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    Artisan::call('db:seed', ['--class' => ReportTypeSeeder::class, '--force' => true]);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->fire = (int) DB::table('report_types')->where('name', 'حريق')->value('id');
});

/** @param array<string, mixed> $columns */
function s8cfDraft(string $userId, array $columns = []): string
{
    $id = (string) DB::scalar(
        "INSERT INTO ai_extractions (user_id, input_mode, input_text, extracted_description, status, expires_at, nlp_model_version)
         VALUES (?, 'text', 'نص المصدر', 'الوصف المقترح', 'pending_review', now() + interval '168 hours', 'nlp@1') RETURNING id",
        [$userId],
    );
    if ($columns !== []) {
        DB::table('ai_extractions')->where('id', $id)->update($columns);
    }

    return $id;
}

function s8cfConfirm(object $test, string $id, ?array $body = null, ?object $user = null): TestResponse
{
    $headers = bearer($user ?? $test->citizen);
    if ($body !== null && $body !== []) {
        return $test->postJson("/api/v1/me/ai-drafts/{$id}/confirm", $body, $headers);
    }
    // `{}` or no body at all, as a client sends them (postJson would send "[]", a 400: the body must be an object).
    $server = ['HTTP_AUTHORIZATION' => $headers['Authorization'], 'HTTP_ACCEPT' => 'application/json'];
    if ($body === []) {
        $server['CONTENT_TYPE'] = 'application/json';
    }

    return $test->call('POST', "/api/v1/me/ai-drafts/{$id}/confirm", [], [], [], $server, $body === [] ? '{}' : null);
}

it('FR-017 confirm creates exactly one ai_bot report with the confirmed description, timeline, priority and report.created', function () {
    Event::fake([ReportCreated::class]);
    $id = s8cfDraft($this->citizen->id, ['extracted_type_id' => $this->fire, 'extracted_severity' => 'high', 'extracted_location_text' => 'المزة', 'is_anonymous' => true]);

    $response = s8cfConfirm($this, $id, ['location' => ['latitude' => 33.5031, 'longitude' => 36.2489]])
        ->assertCreated()->assertMatchesContract()
        ->assertJsonPath('draft.status', 'confirmed')
        ->assertJsonPath('report.source', 'ai_bot')
        ->assertJsonPath('report.status', 'received')
        ->assertJsonPath('report.description', 'الوصف المقترح')
        ->assertJsonPath('report.is_anonymous', true)
        ->assertJsonPath('report.report_type.id', $this->fire)
        ->assertJsonPath('report.location.latitude', 33.5031);

    $reportId = $response->json('report.id');
    expect($response->json('draft.report_id'))->toBe($reportId)
        ->and(DB::table('reports')->count())->toBe(1)
        ->and(DB::table('reports')->where('id', $reportId)->value('priority_score'))->toBe(PriorityMatrix::score($this->fire, 'حريق', 'high'))
        ->and(DB::table('report_timeline')->where('report_id', $reportId)->count())->toBe(1);
    Event::assertDispatched(ReportCreated::class, fn (ReportCreated $e) => $e->reportId === $reportId);
})->group('FR-017', 'FR-009', 'FR-022');

it('FR-017 R-WRITE confirm clears expires_at and sets report_id and confirmed_at (the draft becomes permanent)', function () {
    $id = s8cfDraft($this->citizen->id, ['extracted_type_id' => $this->fire]);

    s8cfConfirm($this, $id, [])->assertCreated();

    $row = DB::table('ai_extractions')->where('id', $id)->first();
    expect($row->status)->toBe('confirmed')->and($row->expires_at)->toBeNull()
        ->and($row->report_id)->not->toBeNull()->and($row->confirmed_at)->not->toBeNull();
})->group('FR-017', 'FR-016');

it('FR-017 G9 confirm accepts {} and an empty body; without a location the report has no map point', function (?array $body) {
    $id = s8cfDraft($this->citizen->id, ['extracted_type_id' => $this->fire]);

    $response = s8cfConfirm($this, $id, $body)->assertCreated()->assertMatchesContract();

    expect($response->json('report.location'))->toBeNull()
        ->and(DB::table('reports')->where('id', $response->json('report.id'))->value('location'))->toBeNull();
})->with(['empty object' => [[]], 'empty body' => [null]])->group('FR-017');

it('FR-017 a replay returns 200 with the same report and creates nothing', function () {
    $id = s8cfDraft($this->citizen->id, ['extracted_type_id' => $this->fire]);
    $first = s8cfConfirm($this, $id, [])->assertCreated()->json('report.id');

    s8cfConfirm($this, $id, [])->assertOk()->assertMatchesContract()->assertJsonPath('report.id', $first);

    expect(DB::table('reports')->count())->toBe(1)->and(DB::table('report_timeline')->count())->toBe(1);
})->group('FR-017');

it('FR-017 confirm without a type is 422 report_type_required and creates nothing', function () {
    $id = s8cfDraft($this->citizen->id);

    s8cfConfirm($this, $id, [])->assertStatus(422)->assertMatchesContract()->assertJsonPath('code', 'report_type_required');
    expect(DB::table('reports')->count())->toBe(0)
        ->and(DB::table('ai_extractions')->where('id', $id)->value('status'))->toBe('pending_review');
})->group('FR-017');

it('FR-017 D-25 confirming a draft that holds the SOS type is 422 and creates nothing', function () {
    $sos = (int) DB::table('report_types')->where('name', 'SOS عام')->value('id');
    $id = s8cfDraft($this->citizen->id, ['extracted_type_id' => $sos]);

    s8cfConfirm($this, $id, [])->assertStatus(422)->assertMatchesContract()->assertJsonStructure(['errors' => ['extracted_type_id']]);
    expect(DB::table('reports')->count())->toBe(0);
})->group('FR-017');

it('FR-017 L-5 a stored description over 4000 code points is 422 errors.extracted_description and creates nothing; 4000 is copied in full', function () {
    $long = s8cfDraft($this->citizen->id, ['extracted_type_id' => $this->fire, 'extracted_description' => str_repeat('ح', 4001)]);
    s8cfConfirm($this, $long, [])->assertStatus(422)->assertMatchesContract()->assertJsonStructure(['errors' => ['extracted_description']]);
    expect(DB::table('reports')->count())->toBe(0);

    $exact = s8cfDraft($this->citizen->id, ['extracted_type_id' => $this->fire, 'extracted_description' => str_repeat('ح', 4000)]);
    $reportId = s8cfConfirm($this, $exact, [])->assertCreated()->json('report.id');
    expect(mb_strlen((string) DB::table('reports')->where('id', $reportId)->value('description')))->toBe(4000);
})->group('FR-017');

it('FR-017 confirming a cancelled draft is 409', function () {
    $id = s8cfDraft($this->citizen->id, ['extracted_type_id' => $this->fire, 'status' => 'cancelled']);

    s8cfConfirm($this, $id, [])->assertStatus(409)->assertMatchesContract()->assertJsonPath('code', 'invalid_state_transition');
})->group('FR-017');

it('FR-017 R-READ confirm after expires_at, of a foreign or a missing draft is 404', function (string $case) {
    $id = match ($case) {
        'expired' => s8cfDraft($this->citizen->id, ['extracted_type_id' => $this->fire, 'expires_at' => DB::raw("now() - interval '1 second'")]),
        'foreign' => s8cfDraft(userWithRole(Role::CITIZEN)->id, ['extracted_type_id' => $this->fire]),
        'missing' => '6f1c2b9e-3d4a-4e5f-9a7b-1c2d3e4f5a60',
    };

    s8cfConfirm($this, $id, [])->assertNotFound()->assertMatchesContract();
    expect(DB::table('reports')->count())->toBe(0);
})->with(['expired', 'foreign', 'missing'])->group('FR-017', 'FR-016');

it('FR-017 rejects unknown fields, a bad location and a body over 32 KiB', function () {
    $id = s8cfDraft($this->citizen->id, ['extracted_type_id' => $this->fire]);

    s8cfConfirm($this, $id, ['description' => 'x'])->assertStatus(422)->assertJsonStructure(['errors' => ['description']]);
    s8cfConfirm($this, $id, ['location' => ['latitude' => 91, 'longitude' => 0]])->assertStatus(422);
    s8cfConfirm($this, $id, ['location' => ['latitude' => 1, 'longitude' => 2], 'pad' => str_repeat('a', 33_000)])->assertStatus(413)->assertMatchesContract();
    expect(DB::table('reports')->count())->toBe(0);
})->group('FR-017');

it('FR-017 confirm twice in a row creates one report (the second is a replay)', function () {
    $id = s8cfDraft($this->citizen->id, ['extracted_type_id' => $this->fire]);

    $codes = [s8cfConfirm($this, $id, [])->status(), s8cfConfirm($this, $id, [])->status()];

    expect($codes)->toBe([201, 200])->and(DB::table('reports')->count())->toBe(1);
})->group('FR-017');

it('NFR-011 Q7 confirm shares the manual-report quota; a replay of a confirmed draft is not counted', function () {
    config(['rate-limits.manual_report.per_hour' => 2]);
    $first = s8cfDraft($this->citizen->id, ['extracted_type_id' => $this->fire]);
    $second = s8cfDraft($this->citizen->id, ['extracted_type_id' => $this->fire]);
    $third = s8cfDraft($this->citizen->id, ['extracted_type_id' => $this->fire]);

    s8cfConfirm($this, $first, [])->assertCreated();
    s8cfConfirm($this, $second, [])->assertCreated();
    s8cfConfirm($this, $third, [])->assertStatus(429)->assertMatchesContract()->assertHeader('Retry-After');
    s8cfConfirm($this, $first, [])->assertOk();

    expect(DB::table('reports')->count())->toBe(2);
})->group('NFR-011');

it('NFR-007 only the citizen role may confirm', function () {
    $id = s8cfDraft($this->citizen->id, ['extracted_type_id' => $this->fire]);

    s8cfConfirm($this, $id, [], userWithRole(Role::DISPATCHER))->assertForbidden();
    expect(DB::table('reports')->count())->toBe(0);
})->group('NFR-007');
