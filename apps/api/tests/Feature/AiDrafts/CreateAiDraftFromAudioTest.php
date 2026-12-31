<?php

use App\Modules\AiDrafts\Actions\CreateAiDraftFromAudioAction;
use App\Modules\AiDrafts\DTOs\AiDraftData;
use App\Modules\AiDrafts\DTOs\ExtractionData;
use App\Modules\AiDrafts\DTOs\TranscriptData;
use App\Modules\AiDrafts\Exceptions\AiComponentUnavailable;
use App\Modules\AiDrafts\Gateways\AiServiceGateway;
use App\Modules\AiDrafts\Quota\AiDraftQuota;
use App\Modules\Identity\Models\Role;
use App\Modules\Reporting\Exceptions\ReportMediaProbeTimedOut;
use App\Modules\Reporting\Exceptions\ReportMediaProbeUnavailable;
use App\Modules\Reporting\Services\Media\ReportMediaProbe;
use App\Support\RequestId\RequestId;
use App\Support\Time\Deadline;
use App\Support\Time\MonotonicClock;
use Database\Seeders\ReportTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Tests\Support\FakeAiServiceGateway;
use Tests\Support\FakeMonotonicClock;

/*
| S8 A5 commit 3: CreateAiDraftFromAudioAction (FR-014, FR-018, NFR-015; plan §3.2 audio path, §3.6 VAL-1
| option V-a, §3.8 ERR-MAP). FFprobe is mocked as in the manual-report tests (it isn't installed in CI).
*/

uses(RefreshDatabase::class);

const S8_AUDIO_DECODED = ['streams' => [['codec_type' => 'audio', 'sample_rate' => '8000', 'duration_ts' => 8000, 'time_base' => '1/8000']]];

beforeEach(function () {
    seedIdentity();
    Artisan::call('db:seed', ['--class' => ReportTypeSeeder::class, '--force' => true]);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->clock = new FakeMonotonicClock;
    app()->instance(MonotonicClock::class, $this->clock);
    $this->gateway = new FakeAiServiceGateway;
    app()->instance(AiServiceGateway::class, $this->gateway);
    $this->probeTimeouts = [];
    $this->probe = fn (string $bytes, string $demuxer, bool $video, ?int $timeout = null) => S8_AUDIO_DECODED
        + ['frames' => [['nb_samples' => intdiv(strlen($bytes) - 44, 2)]]];
    $this->mock(ReportMediaProbe::class)->shouldReceive('inspect')->andReturnUsing(function (...$args) {
        $this->probeTimeouts[] = $args[3] ?? null;

        return ($this->probe)(...$args);
    });
    RequestId::set('req-s8-a5-audio');
});

function s8Wav(int $samples = 8000): string
{
    $pcm = str_repeat("\0", $samples * 2);
    $body = 'WAVEfmt '.pack('VvvVVvv', 16, 1, 1, 8000, 16000, 2, 16).'data'.pack('V', strlen($pcm)).$pcm;

    return 'RIFF'.pack('V', strlen($body)).$body;
}

/** A real temporary upload, like the one PHP hands to Laravel; its path is what H2 must delete. */
function s8Upload(string $bytes, string $name = 'voice.wav'): UploadedFile
{
    $path = tempnam(sys_get_temp_dir(), 's8up');
    file_put_contents($path, $bytes);

    return new UploadedFile($path, $name, 'audio/wav', null, true);
}

function s8Audio(object $test, ?UploadedFile $file = null, float $seconds = 60): AiDraftData
{
    $file ??= s8Upload(s8Wav());
    $test->upload = $file->getPathname();

    return app(CreateAiDraftFromAudioAction::class)->handle(
        $test->citizen->id, $file, false, new Deadline($test->clock->nowNs() + (int) ($seconds * 1_000_000_000), $test->clock),
    );
}

function s8AudioOutcome(object $test, ?UploadedFile $file = null, float $seconds = 60): AiDraftData|Throwable
{
    try {
        return s8Audio($test, $file, $seconds);
    } catch (Throwable $e) {
        return $e;
    }
}

function s8StagingLeftovers(): array
{
    return glob(config('report-media.staging').DIRECTORY_SEPARATOR.'*.probe') ?: [];
}

it('FR-018 NFR-014 drops the audio before text extraction begins', function () {
    $present = [];
    $this->gateway->during = function () use (&$present) {
        $present[] = is_file($this->upload);
    };
    s8Audio($this);

    expect($present)->toBe([true, false]);
})->group('FR-018', 'NFR-014');

it('FR-014 creates a voice draft whose source text is the safely cleaned transcript', function () {
    $draft = s8Audio($this);

    $row = DB::table('ai_extractions')->where('id', $draft->id)->first();
    expect($row->input_mode)->toBe('voice')
        ->and($row->input_text)->toBe('في حريق بالمزة')
        ->and($row->extracted_description)->toBe('في حريق بالمزة')
        ->and($row->stt_model_version)->toBe('large-v3-turbo@test/int8')
        ->and($row->nlp_model_version)->toBe('istigaba-incident-0.1.0+test')
        ->and($this->gateway->calls[0][0])->toBe('transcribe')
        ->and($this->gateway->calls[1])->toBe(['extract:transcript', 'في حريق بالمزة'])
        ->and($this->gateway->audioSeen[0])->toBe(s8Wav())
        ->and(DB::table('reports')->count())->toBe(0);
})->group('FR-014', 'FR-015');

it('FR-014 FR-015 uses a transient voice analysis copy only locally and keeps the review source', function (string $environment) {
    app()->detectEnvironment(fn () => $environment);
    $source = 'في حريب بمستودع خلف السوق الأديم والدخان طالع';
    $analysis = $environment === 'local' ? 'في حريق بمستودع خلف السوق القديم والدخان طالع' : $source;
    $location = $environment === 'local' ? 'خلف السوق القديم' : 'خلف السوق الأديم';
    $this->gateway->transcript = new TranscriptData($source, 'large-v3@test');
    $this->gateway->extraction = new ExtractionData(null, 'low', $location, 'frozen@test');

    $draft = s8Audio($this);
    $row = DB::table('ai_extractions')->where('id', $draft->id)->first();
    expect($this->gateway->calls)->toHaveCount(2)
        ->and($this->gateway->calls[1])->toBe(['extract:transcript', $analysis])
        ->and($row->input_text)->toBe($source)
        ->and($row->extracted_description)->toBe($source)
        ->and($row->extracted_location_text)->toBe($location)
        ->and($row->extracted_type_id)->toBeNull()
        ->and($row->extracted_severity)->toBe('low')
        ->and(DB::table('reports')->count())->toBe(0);
})->with(['local', 'staging', 'production'])->group('FR-014', 'FR-015');

it('FR-014 VAL-1 V-a the AI path probes with min(4 s, remaining − 3 s), never the 8 s default', function () {
    s8Audio($this);

    expect($this->probeTimeouts)->toBe([4]);
})->group('FR-014', 'NFR-003');

// ---- H2 / NFR-015: zero audio files on every path -----------------------------------------------

it('FR-018 NFR-015 leaves zero audio files, including the media staging folder, on every path', function (string $path, Closure $arrange, ?string $expected) {
    $before = s8StagingLeftovers();
    $arrange($this);

    $outcome = s8AudioOutcome($this);

    if ($expected === null) {
        expect($outcome)->toBeInstanceOf(AiDraftData::class, $path);
    } else {
        expect($outcome)->toBeInstanceOf($expected, $path);
    }
    expect(file_exists($this->upload))->toBeFalse($path)
        ->and(s8StagingLeftovers())->toBe($before, $path);
})->with([
    'success' => ['success', fn () => null, null],
    'transcribe failure' => ['transcribe failure', fn ($t) => $t->gateway->transcribeError = new AiComponentUnavailable(true, 'no_speech'), AiComponentUnavailable::class],
    'probe timeout' => ['probe timeout', fn ($t) => $t->probe = fn () => throw new ReportMediaProbeTimedOut('x'), AiComponentUnavailable::class],
    'transcription read timeout' => ['transcription read timeout', fn ($t) => $t->gateway->transcribeError = new AiComponentUnavailable(true, 'transport_failed'), AiComponentUnavailable::class],
    'ai-service unreachable' => ['ai-service unreachable', fn ($t) => $t->gateway->transcribeError = new AiComponentUnavailable(false, 'connect_failed'), AiComponentUnavailable::class],
    'extract failure' => ['extract failure', fn ($t) => $t->gateway->extractError = new AiComponentUnavailable(true, 'inference_failed'), AiComponentUnavailable::class],
    'DB failure' => ['DB failure', fn () => DB::statement('ALTER TABLE ai_extractions ADD CONSTRAINT s8_audio_block CHECK (input_text IS NULL)'), Throwable::class],
    'invalid media' => ['invalid media', fn ($t) => $t->probe = fn () => ['streams' => []], ValidationException::class],
    'probe start failure' => ['probe start failure', fn ($t) => $t->probe = fn () => throw new ReportMediaProbeUnavailable('x'), AiComponentUnavailable::class],
])->group('FR-018', 'NFR-015');

it('FR-018 NFR-015 a deadline too short to start validation still deletes the upload', function () {
    $e = s8AudioOutcome($this, seconds: 7.9);

    expect($e)->toBeInstanceOf(AiComponentUnavailable::class)
        ->and($e->inferenceAttempted)->toBeFalse()
        ->and(file_exists($this->upload))->toBeFalse()
        ->and($this->probeTimeouts)->toBe([]);
})->group('FR-018', 'NFR-015', 'NFR-003');

// ---- VAL-1 classification ------------------------------------------------------------------------

it('FR-014 invalid media returns 422 on errors.audio, calls no AI and consumes no quota', function () {
    $this->probe = fn () => ['streams' => []];

    $e = s8AudioOutcome($this);

    expect($e)->toBeInstanceOf(ValidationException::class)
        ->and(array_keys($e->errors()))->toBe(['audio'])
        ->and($this->gateway->calls)->toBe([])
        ->and(app(AiDraftQuota::class)->used($this->citizen->id))->toBe(0);
})->group('FR-014', 'NFR-011');

it('FR-014 rejects audio over 5 MiB, over 60 s, or that is not audio with 422', function (string $bytes) {
    $e = s8AudioOutcome($this, s8Upload($bytes));

    expect($e)->toBeInstanceOf(ValidationException::class)
        ->and(array_keys($e->errors()))->toBe(['audio'])
        ->and($this->gateway->calls)->toBe([]);
})->with([
    'over 5 MiB' => [s8Wav(intdiv(5 * 1024 * 1024, 2))],
    'over 60 s' => [s8Wav(8000 * 61)],
    'an image' => ["\x89PNG\r\n\x1a\n".str_repeat("\0", 64)],
])->group('FR-014');

it('FR-014 a probe timeout on the AI path returns 503 with fallback, not 422, and consumes no quota', function () {
    $this->probe = fn () => throw new ReportMediaProbeTimedOut('x');

    $e = s8AudioOutcome($this);

    expect($e)->toBeInstanceOf(AiComponentUnavailable::class)
        ->and($e->inferenceAttempted)->toBeFalse()
        ->and($this->gateway->calls)->toBe([])
        ->and(app(AiDraftQuota::class)->used($this->citizen->id))->toBe(0);
})->group('FR-014', 'NFR-011');

it('FR-014 a missing ffprobe binary returns 503 on the AI path and is logged as media.probe_unavailable', function () {
    Log::spy();
    $this->probe = fn () => throw new ReportMediaProbeUnavailable('x');

    $e = s8AudioOutcome($this);

    expect($e)->toBeInstanceOf(AiComponentUnavailable::class)->and($e->inferenceAttempted)->toBeFalse();
    Log::shouldHaveReceived('error')->withArgs(fn (string $event) => $event === 'media.probe_unavailable')->once();
})->group('FR-014');

it('FR-014 validation guards G1 and G2 hold at their boundaries', function (float $seconds, ?int $probe) {
    $outcome = s8AudioOutcome($this, seconds: $seconds);

    if ($probe === null) {
        expect($outcome)->toBeInstanceOf(AiComponentUnavailable::class)->and($this->probeTimeouts)->toBe([]);
    } else {
        expect($this->probeTimeouts)->toBe([$probe]);
    }
})->with([
    'G1 exactly 8 s' => [8.0, 4],
    'G1 just below' => [7.999, null],
    '9.5 s left' => [9.5, 4],
])->group('FR-014', 'NFR-003');

it('FR-014 NFR-011 a transcription failure after inference stores no draft and consumes quota', function () {
    $this->gateway->transcribeError = new AiComponentUnavailable(true, 'no_speech');

    s8AudioOutcome($this);

    expect(DB::table('ai_extractions')->count())->toBe(0)
        ->and(app(AiDraftQuota::class)->used($this->citizen->id))->toBe(1);
})->group('FR-014', 'NFR-011');

it('FR-014 a transcript that is empty after cleanup is treated as no speech (503, counted)', function () {
    $this->gateway->transcript = new TranscriptData("\u{200B} \u{0007}", 'm@1/int8');

    $e = s8AudioOutcome($this);

    expect($e)->toBeInstanceOf(AiComponentUnavailable::class)
        ->and($e->inferenceAttempted)->toBeTrue()
        ->and(collect($this->gateway->calls)->pluck(0)->all())->toBe(['transcribe'])
        ->and(app(AiDraftQuota::class)->used($this->citizen->id))->toBe(1);
})->group('FR-014', 'NFR-011');
