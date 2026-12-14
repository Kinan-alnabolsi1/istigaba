<?php

use App\Modules\AiDrafts\Exceptions\AiInputTooLong;
use App\Modules\AiDrafts\Gateways\AiServiceGateway;
use App\Modules\AiDrafts\Gateways\HttpAiServiceGateway;
use App\Modules\AiDrafts\Quota\AiDraftQuota;
use App\Modules\Identity\Models\Role;
use App\Modules\Reporting\Services\Media\ReportMediaProbe;
use App\Support\Time\MonotonicClock;
use Database\Seeders\ReportTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\Support\FakeAiServiceGateway;
use Tests\Support\FakeMonotonicClock;

/*
| S8 A5 commit 4: the five /me/ai-drafts operations before confirm (FR-013, FR-014, FR-016, FR-009, FR-018).
| Every response is validated against docs/api/openapi.yaml.
*/

uses(RefreshDatabase::class);

const S8EP_DRAFT_KEYS = ['id', 'input_mode', 'input_text', 'extracted_type', 'extracted_severity', 'extracted_location_text',
    'extracted_description', 'is_anonymous', 'status', 'report_id', 'confirmed_at', 'created_at'];

beforeEach(function () {
    seedIdentity();
    Artisan::call('db:seed', ['--class' => ReportTypeSeeder::class, '--force' => true]);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->other = userWithRole(Role::CITIZEN);
    app()->instance(MonotonicClock::class, new FakeMonotonicClock);
    $this->gateway = new FakeAiServiceGateway;
    app()->instance(AiServiceGateway::class, $this->gateway);
    $this->mock(ReportMediaProbe::class)->shouldReceive('inspect')->andReturnUsing(fn (string $bytes) => [
        'streams' => [['codec_type' => 'audio', 'sample_rate' => '8000', 'duration_ts' => 8000, 'time_base' => '1/8000']],
        'frames' => [['nb_samples' => intdiv(strlen($bytes) - 44, 2)]],
    ]);
    $this->fire = (int) DB::table('report_types')->where('name', 'حريق')->value('id');
});

function s8epDraft(string $userId, string $status = 'pending_review', string $expiresIn = '168 hours'): string
{
    $expires = $status === 'confirmed' ? 'NULL' : "now() + interval '{$expiresIn}'";

    return (string) DB::scalar(
        "INSERT INTO ai_extractions (user_id, input_mode, input_text, extracted_description, status, expires_at, nlp_model_version, stt_model_version)
         VALUES (?, 'voice', 'نص المصدر', 'نص المصدر', ?::extraction_status, {$expires}, 'nlp@1', 'stt@1') RETURNING id",
        [$userId, $status],
    );
}

function s8epExpiry(string $id): ?string
{
    return DB::scalar('SELECT expires_at::text FROM ai_extractions WHERE id = ?', [$id]);
}

function s8epWav(int $samples = 8000): string
{
    $pcm = str_repeat("\0", $samples * 2);
    $body = 'WAVEfmt '.pack('VvvVVvv', 16, 1, 1, 8000, 16000, 2, 16).'data'.pack('V', strlen($pcm)).$pcm;

    return 'RIFF'.pack('V', strlen($body)).$body;
}

/** @return array<string, string> real clients always send the multipart Content-Type */
function s8epMultipart(object $user): array
{
    return bearer($user) + ['Accept' => 'application/json', 'Content-Type' => 'multipart/form-data; boundary=s8ep'];
}

function s8epAudio(): UploadedFile
{
    $path = tempnam(sys_get_temp_dir(), 's8ep');
    file_put_contents($path, s8epWav());

    return new UploadedFile($path, 'voice.wav', 'audio/wav', null, true);
}

// ---- POST /me/ai-drafts/text ---------------------------------------------------------------------

it('FR-013 creates a text draft (201) with exactly the contract fields and nothing internal', function () {
    $response = $this->postJson('/api/v1/me/ai-drafts/text', ['input_text' => 'في حريق بالمزة'], bearer($this->citizen))
        ->assertCreated()->assertMatchesContract();

    expect(array_keys($response->json()))->toEqualCanonicalizing(S8EP_DRAFT_KEYS)
        ->and($response->json('extracted_type'))->toBe(['id' => $this->fire, 'category' => 'الطوارئ المدنية', 'name' => 'حريق'])
        ->and($response->json('extracted_description'))->toBe('في حريق بالمزة')
        ->and($response->json('status'))->toBe('pending_review');
    $body = $response->getContent();
    foreach (['model_version', 'confidence', 'expires_at', 'user_id', 'nlp@', 'istigaba-incident'] as $leak) {
        expect($body)->not->toContain($leak);
    }
})->group('FR-013', 'FR-015', 'FR-018');

it('FR-014 NFR-020 the assistant disabled answers 503 with fallback, calls no AI and consumes no quota', function () {
    app()->forgetInstance(AiServiceGateway::class);
    app()->bind(AiServiceGateway::class, HttpAiServiceGateway::class);
    config(['ai.enabled' => false]);
    Http::fake();

    $this->postJson('/api/v1/me/ai-drafts/text', ['input_text' => 'حريق'], bearer($this->citizen))
        ->assertStatus(503)->assertMatchesContract()
        ->assertJson(['code' => 'ai_component_unavailable', 'fallback' => 'manual_report']);
    Http::assertNothingSent();
    expect(DB::table('ai_extractions')->count())->toBe(0)
        ->and(app(AiDraftQuota::class)->used($this->citizen->id))->toBe(0);
})->group('FR-014', 'NFR-020', 'NFR-011');

it('FR-013 maps input_too_long to 422 errors.input_text and consumes no quota', function () {
    $this->gateway->extractError = new AiInputTooLong;

    $this->postJson('/api/v1/me/ai-drafts/text', ['input_text' => 'حريق'], bearer($this->citizen))
        ->assertStatus(422)->assertMatchesContract()
        ->assertJsonPath('code', 'input_too_long')->assertJsonStructure(['errors' => ['input_text']]);
    expect(app(AiDraftQuota::class)->used($this->citizen->id))->toBe(0);
})->group('FR-013', 'NFR-011');

it('FR-013 rejects a text body over 32 KiB with 413 and never truncates', function () {
    $this->postJson('/api/v1/me/ai-drafts/text', ['input_text' => str_repeat('ح', 17_000)], bearer($this->citizen))
        ->assertStatus(413)->assertMatchesContract()->assertJsonPath('code', 'payload_too_large');
    expect(DB::table('ai_extractions')->count())->toBe(0)->and($this->gateway->calls)->toBe([]);
})->group('FR-013');

it('FR-013 NFR-014 rejects unknown fields (no identity can be passed along) and a non-JSON body', function () {
    $this->postJson('/api/v1/me/ai-drafts/text', ['input_text' => 'حريق', 'user_id' => 'x'], bearer($this->citizen))
        ->assertStatus(422)->assertMatchesContract()->assertJsonStructure(['errors' => ['user_id']]);
    $this->call('POST', '/api/v1/me/ai-drafts/text', [], [], [], $this->transformHeadersToServerVars(bearer($this->citizen) + ['Content-Type' => 'text/plain', 'Accept' => 'application/json']), 'حريق')
        ->assertStatus(400);
    $this->postJson('/api/v1/me/ai-drafts/text', ['input_text' => ''], bearer($this->citizen))->assertStatus(422);
    expect($this->gateway->calls)->toBe([]);
})->group('FR-013', 'NFR-014');

it('FR-013 NFR-003 the text deadline is 15 s from the request start', function () {
    $seen = null;
    $this->gateway->during = function () use (&$seen) {
        $seen = true;
    };

    $this->postJson('/api/v1/me/ai-drafts/text', ['input_text' => 'حريق'], bearer($this->citizen))->assertCreated();

    expect($seen)->toBeTrue()
        ->and($this->gateway->deadlines[0])->toEqualWithDelta(15.0, 0.001);
})->group('FR-013', 'NFR-003');

// ---- POST /me/ai-drafts/audio --------------------------------------------------------------------

it('FR-014 creates a voice draft from multipart audio (201) and deletes the upload', function () {
    $file = s8epAudio();
    $path = $file->getPathname();

    $this->post('/api/v1/me/ai-drafts/audio', ['audio' => $file, 'is_anonymous' => 'true'], s8epMultipart($this->citizen))
        ->assertCreated()->assertMatchesContract()
        ->assertJsonPath('input_mode', 'voice')->assertJsonPath('is_anonymous', true);
    expect(file_exists($path))->toBeFalse()
        ->and($this->gateway->deadlines[0])->toEqualWithDelta(60.0, 0.001);
})->group('FR-014', 'FR-018', 'NFR-015', 'NFR-003');

it('FR-009 G7 multipart is_anonymous accepts true, false, 1, 0, "true" and "false"', function (string $value, bool $expected) {
    $this->post('/api/v1/me/ai-drafts/audio', ['audio' => s8epAudio(), 'is_anonymous' => $value], s8epMultipart($this->citizen))
        ->assertCreated()->assertJsonPath('is_anonymous', $expected);
})->with([['true', true], ['false', false], ['1', true], ['0', false]])->group('FR-009');

it('FR-009 G7 any other is_anonymous value is 422 and calls no AI', function () {
    $this->post('/api/v1/me/ai-drafts/audio', ['audio' => s8epAudio(), 'is_anonymous' => 'yes'], s8epMultipart($this->citizen))
        ->assertStatus(422)->assertJsonStructure(['errors' => ['is_anonymous']]);
    expect($this->gateway->calls)->toBe([]);
})->group('FR-009');

it('FR-014 rejects an audio body over 6 MiB with 413 and a missing or extra part with 422', function () {
    $this->withServerVariables(['CONTENT_LENGTH' => (string) (6 * 1024 * 1024 + 1)])
        ->post('/api/v1/me/ai-drafts/audio', ['audio' => s8epAudio()], s8epMultipart($this->citizen))
        ->assertStatus(413)->assertMatchesContract();
    $this->withServerVariables([])->post('/api/v1/me/ai-drafts/audio', ['is_anonymous' => '1'], s8epMultipart($this->citizen))
        ->assertStatus(422)->assertJsonStructure(['errors' => ['audio']]);
    $this->post('/api/v1/me/ai-drafts/audio', ['audio' => s8epAudio(), 'user_id' => 'x'], s8epMultipart($this->citizen))
        ->assertStatus(422)->assertJsonStructure(['errors' => ['user_id']]);
    expect($this->gateway->calls)->toBe([]);
})->group('FR-014', 'NFR-014');

// ---- GET /me/ai-drafts/{id} ----------------------------------------------------------------------

it('FR-016 returns the author\'s draft and never changes its expiry', function () {
    $id = s8epDraft($this->citizen->id);
    $before = s8epExpiry($id);

    $this->getJson("/api/v1/me/ai-drafts/{$id}", bearer($this->citizen))->assertOk()->assertMatchesContract()
        ->assertJsonPath('id', $id)->assertJsonPath('input_text', 'نص المصدر');
    expect(s8epExpiry($id))->toBe($before);
})->group('FR-016');

it('FR-016 G8 foreign, missing, malformed and expired drafts are 404 on get, update and cancel', function (string $case) {
    $id = match ($case) {
        'foreign' => s8epDraft($this->other->id),
        'missing' => '6f1c2b9e-3d4a-4e5f-9a7b-1c2d3e4f5a60',
        'malformed' => 'not-a-uuid',
        'expired' => s8epDraft($this->citizen->id, expiresIn: '-1 second'),
    };

    $this->getJson("/api/v1/me/ai-drafts/{$id}", bearer($this->citizen))->assertNotFound()->assertMatchesContract();
    $this->patchJson("/api/v1/me/ai-drafts/{$id}", ['is_anonymous' => true], bearer($this->citizen))->assertNotFound();
    $this->postJson("/api/v1/me/ai-drafts/{$id}/cancel", [], bearer($this->citizen))->assertNotFound();
})->with(['foreign', 'missing', 'malformed', 'expired'])->group('FR-016');

it('FR-016 R-READ an expired draft is 404 before the purge deletes it', function () {
    $id = s8epDraft($this->citizen->id, expiresIn: '-1 minute');

    $this->getJson("/api/v1/me/ai-drafts/{$id}", bearer($this->citizen))->assertNotFound();
    expect(DB::table('ai_extractions')->where('id', $id)->exists())->toBeTrue();
})->group('FR-016');

// ---- PATCH /me/ai-drafts/{id} --------------------------------------------------------------------

it('FR-016 FR-009 a successful edit applies the fields, sets edited and moves expiry to database now plus 168 hours', function () {
    $id = s8epDraft($this->citizen->id, expiresIn: '1 hour');

    $this->patchJson("/api/v1/me/ai-drafts/{$id}", [
        'extracted_type_id' => $this->fire,
        'extracted_severity' => 'critical',
        'extracted_location_text' => 'المزة، جانب الجامع',
        'extracted_description' => 'وصف معدّل',
        'is_anonymous' => true,
    ], bearer($this->citizen))->assertOk()->assertMatchesContract()
        ->assertJsonPath('status', 'edited')->assertJsonPath('extracted_type.id', $this->fire)
        ->assertJsonPath('extracted_description', 'وصف معدّل')->assertJsonPath('input_text', 'نص المصدر')
        ->assertJsonPath('is_anonymous', true);

    $hours = (float) DB::scalar('SELECT EXTRACT(EPOCH FROM (expires_at - now())) / 3600 FROM ai_extractions WHERE id = ?', [$id]);
    expect($hours)->toEqualWithDelta(168.0, 0.01);
})->group('FR-016', 'FR-009');

it('FR-016 L-5 a description of 4000 code points is kept in full, 4001 is 422 and nothing changes', function () {
    $id = s8epDraft($this->citizen->id);
    $before = s8epExpiry($id);

    $this->patchJson("/api/v1/me/ai-drafts/{$id}", ['extracted_description' => str_repeat('ح', 4001)], bearer($this->citizen))
        ->assertStatus(422)->assertMatchesContract()->assertJsonStructure(['errors' => ['extracted_description']]);
    expect(s8epExpiry($id))->toBe($before)
        ->and(DB::table('ai_extractions')->where('id', $id)->value('status'))->toBe('pending_review');

    $this->patchJson("/api/v1/me/ai-drafts/{$id}", ['extracted_description' => str_repeat('ح', 4000)], bearer($this->citizen))->assertOk();
    expect(mb_strlen((string) DB::table('ai_extractions')->where('id', $id)->value('extracted_description')))->toBe(4000);
})->group('FR-016');

it('FR-016 rejects input_text, an empty body, the SOS type, an unknown type and a long location with 422', function (array $body, string $field) {
    $id = s8epDraft($this->citizen->id);
    $before = s8epExpiry($id);
    if ($field === 'extracted_type_id' && ($body['extracted_type_id'] ?? null) === 'SOS') {
        $body['extracted_type_id'] = (int) DB::table('report_types')->where('name', 'SOS عام')->value('id');
    }

    $response = $body === []
        // An empty JSON object, as a client sends it ("[]" would be a 400: the body must be an object).
        ? $this->call('PATCH', "/api/v1/me/ai-drafts/{$id}", [], [], [], $this->transformHeadersToServerVars(bearer($this->citizen) + ['Content-Type' => 'application/json', 'Accept' => 'application/json']), '{}')
        : $this->patchJson("/api/v1/me/ai-drafts/{$id}", $body, bearer($this->citizen));
    $response->assertStatus(422)->assertMatchesContract()->assertJsonStructure(['errors' => [$field]]);
    expect(s8epExpiry($id))->toBe($before);
})->with([
    'input_text' => [['input_text' => 'جديد'], 'input_text'],
    'empty body' => [[], 'body'],
    'SOS type' => [['extracted_type_id' => 'SOS'], 'extracted_type_id'],
    'unknown type' => [['extracted_type_id' => 999999], 'extracted_type_id'],
    'location over 255' => [['extracted_location_text' => str_repeat('م', 256)], 'extracted_location_text'],
    'bad severity' => [['extracted_severity' => 'extreme'], 'extracted_severity'],
])->group('FR-016');

it('FR-016 rejects a PATCH body over 32 KiB with 413', function () {
    $id = s8epDraft($this->citizen->id);

    $this->patchJson("/api/v1/me/ai-drafts/{$id}", ['extracted_description' => str_repeat('ح', 17_000)], bearer($this->citizen))
        ->assertStatus(413)->assertMatchesContract();
})->group('FR-016');

it('FR-016 G3 editing a confirmed or cancelled draft is 409 invalid_state_transition', function (string $status) {
    $id = s8epDraft($this->citizen->id, $status);

    $this->patchJson("/api/v1/me/ai-drafts/{$id}", ['is_anonymous' => true], bearer($this->citizen))
        ->assertStatus(409)->assertMatchesContract()->assertJsonPath('code', 'invalid_state_transition');
})->with(['confirmed', 'cancelled'])->group('FR-016');

// ---- POST /me/ai-drafts/{id}/cancel --------------------------------------------------------------

it('FR-016 R-WRITE the first cancel sets cancelled and moves expiry; a repeated cancel is 200 and changes nothing', function () {
    $id = s8epDraft($this->citizen->id, expiresIn: '1 hour');

    $this->postJson("/api/v1/me/ai-drafts/{$id}/cancel", [], bearer($this->citizen))->assertOk()->assertMatchesContract()
        ->assertJsonPath('status', 'cancelled');
    $first = s8epExpiry($id);
    $hours = (float) DB::scalar('SELECT EXTRACT(EPOCH FROM (expires_at - now())) / 3600 FROM ai_extractions WHERE id = ?', [$id]);

    $this->postJson("/api/v1/me/ai-drafts/{$id}/cancel", [], bearer($this->citizen))->assertOk()->assertJsonPath('status', 'cancelled');

    expect($hours)->toEqualWithDelta(168.0, 0.01)->and(s8epExpiry($id))->toBe($first);
})->group('FR-016');

it('FR-016 cancelling a confirmed draft is 409', function () {
    $id = s8epDraft($this->citizen->id, 'confirmed');

    $this->postJson("/api/v1/me/ai-drafts/{$id}/cancel", [], bearer($this->citizen))->assertStatus(409)->assertMatchesContract();
})->group('FR-016');

// ---- Authorization -------------------------------------------------------------------------------

it('NFR-007 only citizens reach the AI draft operations', function (string $role) {
    $user = userWithRole($role);
    $id = s8epDraft($this->citizen->id);

    $this->postJson('/api/v1/me/ai-drafts/text', ['input_text' => 'حريق'], bearer($user))->assertForbidden();
    $this->getJson("/api/v1/me/ai-drafts/{$id}", bearer($user))->assertForbidden();
    $this->getJson("/api/v1/me/ai-drafts/{$id}")->assertUnauthorized();
})->with([Role::DISPATCHER, Role::SYSTEM_ADMINISTRATOR, Role::FIELD_UNIT_REPRESENTATIVE])->group('NFR-007');
