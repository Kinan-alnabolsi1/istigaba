<?php

use App\Modules\AiDrafts\Enums\AiDraftStatus;
use App\Modules\AiDrafts\Http\Middleware\LimitAiDraftBody;
use App\Modules\AiDrafts\Models\AiDraft;
use App\Modules\AiDrafts\Services\AiDraftTransitions;
use App\Modules\AiDrafts\Services\AiTypeSlugMap;
use App\Modules\AiDrafts\Services\SourceText;
use App\Modules\Identity\Models\Role;
use App\Support\Exceptions\InvalidStateTransition;
use Database\Seeders\ReportTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Exceptions\PostTooLargeException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

/*
| S8 A5 commit 1 (plan §3.2, §3.8, §3.9 T3, §3.10): the draft model, its transition table, the C1 slug map,
| the T3 source-text cleanup and the body caps (L-1, L-1u, Q5).
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    Artisan::call('db:seed', ['--class' => ReportTypeSeeder::class, '--force' => true]);
    $this->citizen = userWithRole(Role::CITIZEN);
});

function s8Draft(string $userId, array $attributes = []): AiDraft
{
    $id = (string) DB::scalar(
        "INSERT INTO ai_extractions (user_id, input_mode, input_text, extracted_description, status, expires_at, nlp_model_version)
         VALUES (?, 'text', 'x', 'x', 'pending_review', now() + interval '168 hours', 'v@1') RETURNING id",
        [$userId],
    );
    if ($attributes !== []) {
        DB::table('ai_extractions')->where('id', $id)->update($attributes);
    }

    return AiDraft::query()->findOrFail($id);
}

// ---- Model ---------------------------------------------------------------------------------------

it('FR-016 R-WRITE expires_at and the model versions are never mass assignable', function () {
    $draft = s8Draft($this->citizen->id);
    $before = $draft->expires_at?->toIso8601String();

    $draft->fill(['expires_at' => now()->addYears(5), 'stt_model_version' => 'x', 'nlp_model_version' => 'y', 'extracted_location_text' => 'المزة']);
    $draft->save();
    $draft->refresh();

    expect($draft->expires_at?->toIso8601String())->toBe($before)
        ->and($draft->nlp_model_version)->toBe('v@1')
        ->and($draft->stt_model_version)->toBeNull()
        ->and($draft->extracted_location_text)->toBe('المزة');
})->group('FR-016');

it('FR-016 R-WRITE an internal write leaves expires_at unchanged', function () {
    $draft = s8Draft($this->citizen->id);
    $before = DB::scalar('SELECT expires_at FROM ai_extractions WHERE id = ?', [$draft->id]);

    $draft->forceFill(['nlp_model_version' => 'v@2'])->save();

    expect(DB::scalar('SELECT expires_at FROM ai_extractions WHERE id = ?', [$draft->id]))->toBe($before);
})->group('FR-016');

it('FR-016 the model has no updated_at column to write', function () {
    $draft = s8Draft($this->citizen->id);

    $draft->forceFill(['extracted_location_text' => 'جديد'])->save();

    expect($draft->usesTimestamps())->toBeFalse();
})->group('FR-016');

// ---- Transitions ---------------------------------------------------------------------------------

it('FR-016 the transition table allows only the approved moves and answers 409 otherwise', function (string $from, string $action, ?string $to) {
    $transitions = new AiDraftTransitions;
    $status = AiDraftStatus::from($from);

    if ($to === null) {
        expect(fn () => $transitions->next($status, $action))->toThrow(InvalidStateTransition::class);
    } else {
        expect($transitions->next($status, $action))->toBe(AiDraftStatus::from($to));
    }
})->with([
    ['pending_review', 'update', 'edited'],
    ['edited', 'update', 'edited'],
    ['pending_review', 'cancel', 'cancelled'],
    ['edited', 'cancel', 'cancelled'],
    ['cancelled', 'cancel', 'cancelled'],
    ['pending_review', 'confirm', 'confirmed'],
    ['edited', 'confirm', 'confirmed'],
    ['confirmed', 'update', null],
    ['cancelled', 'update', null],
    ['confirmed', 'cancel', null],
    ['cancelled', 'confirm', null],
    ['confirmed', 'confirm', null],
])->group('FR-016', 'FR-017');

it('FR-016 an unknown action is a programming error, not a 409', function () {
    expect(fn () => (new AiDraftTransitions)->next(AiDraftStatus::PendingReview, 'delete'))
        ->toThrow(InvalidArgumentException::class);
})->group('FR-016');

// ---- Slug map (C1) -------------------------------------------------------------------------------

it('FR-015 C1 maps each of the 12 slugs to its seeded FR-008 type', function () {
    $map = app(AiTypeSlugMap::class);
    $names = [
        'fire' => 'حريق', 'gas_leak' => 'تسرب غاز', 'collapse' => 'انهيار', 'flood' => 'فيضان',
        'traffic_accident' => 'حادث مروري', 'theft' => 'سرقة', 'suspicious_activity' => 'نشاط مشبوه',
        'harassment' => 'تحرش', 'blackmail' => 'ابتزاز', 'missing_person' => 'مفقود',
        'medical_emergency' => 'حالة صحية طارئة', 'health_hazard' => 'خطر صحي',
    ];

    expect(config('ai.type_slugs'))->toHaveCount(12);
    foreach ($names as $slug => $name) {
        $expected = DB::table('report_types')->where('name', $name)->value('id');
        expect($map->typeId($slug, $this->citizen->id))->toBe($expected, $slug);
    }
})->group('FR-015');

it('FR-015 C1 null, unknown and SOS slugs map to null', function (?string $slug) {
    expect(app(AiTypeSlugMap::class)->typeId($slug, $this->citizen->id))->toBeNull();
})->with([null, 'security', 'sos', 'SOS عام', ''])->group('FR-015');

it('FR-015 C1 a renamed type is no longer mapped', function () {
    DB::table('report_types')->where('name', 'حريق')->update(['name' => 'حريق منزلي']);

    expect(app(AiTypeSlugMap::class)->typeId('fire', $this->citizen->id))->toBeNull();
})->group('FR-015');

it('FR-015 D-25 the SOS type can never be the target of a slug', function () {
    $sosId = DB::table('report_types')->where('name', 'SOS عام')->value('id');
    foreach (array_keys(config('ai.type_slugs')) as $slug) {
        expect(app(AiTypeSlugMap::class)->typeId($slug, $this->citizen->id))->not->toBe($sosId);
    }
})->group('FR-015');

// ---- T3 source text ------------------------------------------------------------------------------

it('FR-014 FR-015 T3 safe cleanup only trims, collapses whitespace and removes control and zero-width characters', function (string $in, string $out) {
    expect(SourceText::clean($in))->toBe($out);
})->with([
    'trim and collapse' => ["  في   حريق\n\n بالمزة \t", 'في حريق بالمزة'],
    'zero-width and bidi marks' => ["حر\u{200B}يق\u{200F} بالمزة\u{FEFF}", 'حريق بالمزة'],
    'control characters' => ["حريق\u{0007}\u{0000} بالمزة", 'حريق بالمزة'],
    'no other change' => ['ALL caps, أَحرُف مُشَكَّلة، ١٢٣ و 123!', 'ALL caps, أَحرُف مُشَكَّلة، ١٢٣ و 123!'],
    'tatweel kept' => ['حـــريق', 'حـــريق'],
    'only noise' => [" \u{200B}\u{0007} ", ''],
])->group('FR-014', 'FR-015');

// ---- Body caps (L-1, L-1u, Q5) -------------------------------------------------------------------

function s8BodyRequest(string $method, string $path, int $bytes, bool $chunked = false, string $type = 'application/json'): Request
{
    $server = ['CONTENT_TYPE' => $type];
    if (! $chunked) {
        $server['CONTENT_LENGTH'] = (string) $bytes;
    }

    return Request::create($path, $method, server: $server, content: str_repeat('a', $chunked ? $bytes : 0));
}

it('FR-013 FR-016 L-1 L-1u a JSON body over 32 KiB on text create, update or confirm is 413', function (string $method, string $path) {
    $middleware = new LimitAiDraftBody;
    $pass = fn () => response('ok');

    expect($middleware->handle(s8BodyRequest($method, $path, 32 * 1024), $pass)->getContent())->toBe('ok');
    expect(fn () => $middleware->handle(s8BodyRequest($method, $path, 32 * 1024 + 1), $pass))
        ->toThrow(PostTooLargeException::class);
    expect(fn () => $middleware->handle(s8BodyRequest($method, $path, 32 * 1024 + 1, chunked: true), $pass))
        ->toThrow(PostTooLargeException::class);
})->with([
    ['POST', '/api/v1/me/ai-drafts/text'],
    ['PATCH', '/api/v1/me/ai-drafts/6f1c2b9e-3d4a-4e5f-9a7b-1c2d3e4f5a60'],
    ['POST', '/api/v1/me/ai-drafts/6f1c2b9e-3d4a-4e5f-9a7b-1c2d3e4f5a60/confirm'],
])->group('FR-013', 'FR-016');

it('FR-014 Q5 an audio body over 6 MiB is 413, up to 6 MiB passes', function () {
    $middleware = new LimitAiDraftBody;
    $pass = fn () => response('ok');
    $path = '/api/v1/me/ai-drafts/audio';

    expect($middleware->handle(s8BodyRequest('POST', $path, 6 * 1024 * 1024, type: 'multipart/form-data; boundary=x'), $pass)->getContent())->toBe('ok');
    expect(fn () => $middleware->handle(s8BodyRequest('POST', $path, 6 * 1024 * 1024 + 1, type: 'multipart/form-data; boundary=x'), $pass))
        ->toThrow(PostTooLargeException::class);
})->group('FR-014');
