<?php

use App\Modules\AiDrafts\Actions\CreateAiDraftFromTextAction;
use App\Modules\AiDrafts\DTOs\AiDraftData;
use App\Modules\AiDrafts\DTOs\ExtractionData;
use App\Modules\AiDrafts\Exceptions\AiComponentUnavailable;
use App\Modules\AiDrafts\Exceptions\AiInputTooLong;
use App\Modules\AiDrafts\Gateways\AiServiceGateway;
use App\Modules\AiDrafts\Quota\AiDraftQuota;
use App\Modules\Identity\Models\Role;
use App\Support\RequestId\RequestId;
use App\Support\Time\Deadline;
use App\Support\Time\MonotonicClock;
use Database\Seeders\ReportTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Tests\Support\FakeAiServiceGateway;
use Tests\Support\FakeMonotonicClock;

/*
| S8 A5 commit 2: CreateAiDraftFromTextAction (FR-013, FR-015; plan §3.2, §3.7, §3.9, §3.10, DB-TO).
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    Artisan::call('db:seed', ['--class' => ReportTypeSeeder::class, '--force' => true]);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->clock = new FakeMonotonicClock;
    app()->instance(MonotonicClock::class, $this->clock);
    $this->gateway = new FakeAiServiceGateway;
    app()->instance(AiServiceGateway::class, $this->gateway);
    RequestId::set('req-s8-a5-text');
});

function s8TextDeadline(FakeMonotonicClock $clock, float $seconds = 15): Deadline
{
    return new Deadline($clock->nowNs() + (int) round($seconds * 1_000_000_000), $clock);
}

function s8CreateText(object $test, string $text = "  في حريق\u{200B}   بالمزة ", bool $anonymous = false, float $seconds = 15): AiDraftData
{
    return app(CreateAiDraftFromTextAction::class)->handle($test->citizen->id, $text, $anonymous, s8TextDeadline($test->clock, $seconds));
}

function s8Try(Closure $call): ?Throwable
{
    try {
        $call();
    } catch (Throwable $e) {
        return $e;
    }

    return null;
}

it('FR-013 leaves typed dialect spelling unchanged even in a local demo', function () {
    app()->detectEnvironment(fn () => 'local');
    $text = 'في حريب بمستودع خلف السوق الأديم والدخان طالع';
    s8CreateText($this, $text);
    expect($this->gateway->calls)->toBe([['extract:text', $text]]);
})->group('FR-013');

it('FR-013 creates a text draft without creating a report', function () {
    $draft = s8CreateText($this);

    $row = DB::table('ai_extractions')->where('id', $draft->id)->first();
    expect($row)->not->toBeNull()
        ->and($row->status)->toBe('pending_review')
        ->and($row->input_mode)->toBe('text')
        ->and($row->user_id)->toBe($this->citizen->id)
        ->and($row->report_id)->toBeNull()
        ->and(DB::table('reports')->count())->toBe(0);
})->group('FR-013');

it('FR-013 FR-015 stores the cleaned source text, a proposed description equal to it, the mapped type and the nlp version only', function () {
    $draft = s8CreateText($this, anonymous: true);

    $row = DB::table('ai_extractions')->where('id', $draft->id)->first();
    $fire = DB::table('report_types')->where('name', 'حريق')->value('id');
    expect($row->input_text)->toBe('في حريق بالمزة')
        ->and($row->extracted_description)->toBe('في حريق بالمزة')
        ->and($row->extracted_type_id)->toBe($fire)
        ->and($row->extracted_severity)->toBe('high')
        ->and($row->extracted_location_text)->toBe('المزة')
        ->and($row->is_anonymous)->toBeTrue()
        ->and($row->nlp_model_version)->toBe('istigaba-incident-0.1.0+test')
        ->and($row->stt_model_version)->toBeNull()
        ->and($draft->extractedType?->id)->toBe($fire)
        ->and($this->gateway->calls)->toBe([['extract:text', 'في حريق بالمزة']]);
})->group('FR-013', 'FR-015');

it('FR-016 R-WRITE create sets expires_at to database now plus 168 hours', function () {
    $draft = s8CreateText($this);

    $hours = (float) DB::scalar('SELECT EXTRACT(EPOCH FROM (expires_at - created_at)) / 3600 FROM ai_extractions WHERE id = ?', [$draft->id]);
    expect($hours)->toEqualWithDelta(168.0, 0.001);
})->group('FR-016');

it('FR-015 H5 low confidence (null labels) is stored as null', function () {
    $this->gateway->extraction = new ExtractionData(null, null, null, 'v@1');

    $draft = s8CreateText($this);

    $row = DB::table('ai_extractions')->where('id', $draft->id)->first();
    expect($row->extracted_type_id)->toBeNull()->and($row->extracted_severity)->toBeNull()->and($row->extracted_location_text)->toBeNull();
})->group('FR-015');

it('FR-015 an unmapped slug stores a null type', function () {
    DB::table('report_types')->where('name', 'حريق')->update(['name' => 'حريق منزلي']);

    $draft = s8CreateText($this);

    expect(DB::table('ai_extractions')->where('id', $draft->id)->value('extracted_type_id'))->toBeNull();
})->group('FR-015');

it('FR-013 text that is empty after cleanup is 422 on input_text, calls no AI and consumes no quota', function () {
    $e = s8Try(fn () => s8CreateText($this, " \u{200B}\u{0007} "));

    expect($e)->toBeInstanceOf(ValidationException::class)
        ->and(array_keys($e->errors()))->toBe(['input_text'])
        ->and($this->gateway->calls)->toBe([])
        ->and(app(AiDraftQuota::class)->used($this->citizen->id))->toBe(0);
})->group('FR-013', 'NFR-011');

it('FR-013 NFR-011 input_too_long stays a 422, stores nothing and consumes no quota', function () {
    $this->gateway->extractError = new AiInputTooLong;

    expect(s8Try(fn () => s8CreateText($this)))->toBeInstanceOf(AiInputTooLong::class)
        ->and(DB::table('ai_extractions')->count())->toBe(0)
        ->and(app(AiDraftQuota::class)->used($this->citizen->id))->toBe(0);
})->group('FR-013', 'NFR-011');

it('FR-014 NFR-011 AI failure before inference stores nothing and consumes no quota', function () {
    $this->gateway->extractError = new AiComponentUnavailable(inferenceAttempted: false, reason: 'busy');

    expect(s8Try(fn () => s8CreateText($this)))->toBeInstanceOf(AiComponentUnavailable::class)
        ->and(DB::table('ai_extractions')->count())->toBe(0)
        ->and(app(AiDraftQuota::class)->used($this->citizen->id))->toBe(0);
})->group('FR-014', 'NFR-011');

it('FR-014 NFR-011 AI failure after dispatch stores nothing and consumes quota', function () {
    $this->gateway->extractError = new AiComponentUnavailable(inferenceAttempted: true, reason: 'inference_failed');

    expect(s8Try(fn () => s8CreateText($this)))->toBeInstanceOf(AiComponentUnavailable::class)
        ->and(DB::table('ai_extractions')->count())->toBe(0)
        ->and(app(AiDraftQuota::class)->used($this->citizen->id))->toBe(1);
})->group('FR-014', 'NFR-011');

it('NFR-003 a write is skipped with 503 when less than 600 ms remain after inference, and the quota is counted', function () {
    // budget_ms = remaining − 500; skipped below 100 ms (DB-TO). The extract call leaves 599 ms.
    $this->gateway->during = fn () => $this->clock->advanceMs(15_000 - 599);

    $e = s8Try(fn () => s8CreateText($this));

    expect($e)->toBeInstanceOf(AiComponentUnavailable::class)
        ->and($e->inferenceAttempted)->toBeTrue()
        ->and(DB::table('ai_extractions')->count())->toBe(0)
        ->and(app(AiDraftQuota::class)->used($this->citizen->id))->toBe(1);
})->group('NFR-003', 'NFR-011');

it('NFR-003 with exactly 600 ms left the write runs with a 100 ms statement timeout', function () {
    $this->gateway->during = fn () => $this->clock->advanceMs(15_000 - 600);
    $sets = [];
    DB::listen(function ($query) use (&$sets) {
        if (str_starts_with(strtoupper($query->sql), 'SET LOCAL')) {
            $sets[] = $query->sql;
        }
    });

    s8CreateText($this);

    expect($sets)->toBe(['SET LOCAL statement_timeout = 100', 'SET LOCAL lock_timeout = 100'])
        ->and(DB::table('ai_extractions')->count())->toBe(1);
})->group('NFR-003');

it('FR-014 a draft write failure after a valid AI response is a server error, counted, logged with the draft id only', function () {
    Log::spy();
    DB::statement('ALTER TABLE ai_extractions ADD CONSTRAINT s8_test_block CHECK (input_text IS NULL)');

    $e = s8Try(fn () => s8CreateText($this));

    expect($e)->not->toBeNull()
        ->and($e)->not->toBeInstanceOf(AiComponentUnavailable::class)
        ->and(app(AiDraftQuota::class)->used($this->citizen->id))->toBe(1);
    Log::shouldHaveReceived('error')->withArgs(fn (string $event, array $ctx = []) => $event === 'ai_drafts.write_failed'
        && is_string($ctx['draft_id'] ?? null)
        && ! str_contains(json_encode($ctx, JSON_UNESCAPED_UNICODE) ?: '', 'حريق'))->once();
})->group('FR-014', 'NFR-011');
