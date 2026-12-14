<?php

use App\Modules\AiDrafts\DTOs\ExtractionData;
use App\Modules\AiDrafts\Enums\ExtractSource;
use App\Modules\AiDrafts\Exceptions\AiComponentUnavailable;
use App\Modules\AiDrafts\Exceptions\AiInputTooLong;
use App\Modules\AiDrafts\Gateways\AiServiceGateway;
use App\Support\RequestId\RequestId;
use App\Support\Time\Deadline;
use App\Support\Time\MonotonicClock;
use GuzzleHttp\Exception\ConnectException;
use GuzzleHttp\Exception\ConnectTimeoutException;
use GuzzleHttp\Exception\NetworkException;
use GuzzleHttp\Exception\NetworkTimeoutException;
use GuzzleHttp\Promise\Create;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Tests\Support\FakeMonotonicClock;

/*
| S8 A4: AiServiceGateway (plan §3.2, §3.6 deadline mechanics, §3.8 ERR-MAP). The ai-service is faked;
| a fake monotonic clock stands in for hrtime so deadlines and the "busy within 1 s" rule are exact.
*/

const S8_SECRET_TEXT = 'S8-SECRET-TEXT حريق بالمزة';

beforeEach(function () {
    config([
        'ai.enabled' => true,
        'ai.service_url' => 'http://ai.test',
        'ai.internal_key' => 'k-'.bin2hex(random_bytes(8)),
    ]);
    RequestId::set('req-s8-a4-0001');
    $this->clock = new FakeMonotonicClock;
    app()->instance(MonotonicClock::class, $this->clock);
});

function s8Gateway(): AiServiceGateway
{
    return app(AiServiceGateway::class);
}

function s8Deadline(FakeMonotonicClock $clock, float $seconds): Deadline
{
    return new Deadline($clock->nowNs() + (int) round($seconds * 1_000_000_000), $clock);
}

/** @param array<string, mixed> $overrides */
function s8ExtractOk(array $overrides = []): array
{
    return array_replace([
        'type' => ['label' => 'fire', 'confidence' => 0.91],
        'severity' => ['label' => 'high', 'confidence' => 0.77],
        'location_text' => 'المزة',
        'nlp_model_version' => 'istigaba-incident-0.1.0+syr-incident-v1.0',
    ], $overrides);
}

/**
 * A Guzzle 8 transport failure: ConnectException / ConnectTimeoutException (never connected),
 * NetworkTimeoutException (connected, no response headers in time), NetworkException (reset, nothing received).
 *
 * @param  class-string<NetworkException>  $class
 */
function s8TransportFailure(string $class): Closure
{
    return fn (Request $request) => Create::rejectionFor(new $class('cURL error', $request->toPsrRequest()));
}

function s8Unavailable(Closure $call): AiComponentUnavailable
{
    try {
        $call();
    } catch (AiComponentUnavailable $e) {
        return $e;
    }
    test()->fail('Expected AiComponentUnavailable.');
}

function s8AudioFile(): string
{
    $path = tempnam(sys_get_temp_dir(), 's8a4');
    file_put_contents($path, 'not-really-audio');

    return $path;
}

// ---- Feature gate -------------------------------------------------------------------------------

it('FR-014 NFR-020 the assistant disabled is unavailable without any AI call (not counted)', function () {
    config(['ai.enabled' => false]);
    Http::fake();

    $extract = s8Unavailable(fn () => s8Gateway()->extract('x', s8Deadline($this->clock, 15), ExtractSource::Text));
    $audio = s8AudioFile();
    $transcribe = s8Unavailable(fn () => s8Gateway()->transcribe($audio, 'a.m4a', s8Deadline($this->clock, 60)));
    @unlink($audio);

    expect($extract->inferenceAttempted)->toBeFalse()
        ->and($transcribe->inferenceAttempted)->toBeFalse();
    Http::assertNothingSent();
})->group('FR-014', 'NFR-020');

// ---- What crosses the boundary ------------------------------------------------------------------

it('NFR-014 FR-018 extract sends only the text, the request id and the internal key', function () {
    Http::fake(['ai.test/extract' => Http::response(s8ExtractOk())]);

    s8Gateway()->extract('حريق بالمزة', s8Deadline($this->clock, 15), ExtractSource::Text);

    Http::assertSent(fn (Request $r) => $r->url() === 'http://ai.test/extract'
        && $r->method() === 'POST'
        && $r->data() === ['text' => 'حريق بالمزة']
        && $r->header('X-Internal-Key') === [config('ai.internal_key')]
        && $r->header('X-Request-Id') === ['req-s8-a4-0001']
        && ! $r->hasHeader('Authorization'));
    Http::assertSentCount(1);
})->group('NFR-014', 'FR-018');

it('NFR-014 FR-018 transcribe sends only the audio part, the request id and the internal key', function () {
    Http::fake(['ai.test/transcribe' => Http::response(['text' => 'نص', 'stt_model_version' => 'large-v3-turbo@abc/float16'])]);
    $audio = s8AudioFile();

    $result = s8Gateway()->transcribe($audio, 'voice.m4a', s8Deadline($this->clock, 60));
    @unlink($audio);

    expect($result->text)->toBe('نص')->and($result->sttModelVersion)->toBe('large-v3-turbo@abc/float16');
    Http::assertSent(function (Request $r) {
        $names = array_column($r->data(), 'name');

        return $r->url() === 'http://ai.test/transcribe' && $r->isMultipart() && $names === ['audio']
            && $r->header('X-Request-Id') === ['req-s8-a4-0001'] && ! $r->hasHeader('Authorization');
    });
})->group('NFR-014', 'FR-018');

// ---- Successful extraction ----------------------------------------------------------------------

it('FR-015 extract returns the slug, severity, location text and nlp model version, never a confidence', function () {
    Http::fake(['ai.test/extract' => Http::response(s8ExtractOk())]);

    $result = s8Gateway()->extract('x', s8Deadline($this->clock, 15), ExtractSource::Text);

    expect($result)->toBeInstanceOf(ExtractionData::class)
        ->and($result->typeSlug)->toBe('fire')
        ->and($result->severity)->toBe('high')
        ->and($result->locationText)->toBe('المزة')
        ->and($result->nlpModelVersion)->toBe('istigaba-incident-0.1.0+syr-incident-v1.0')
        ->and(array_keys(get_object_vars($result)))->toBe(['typeSlug', 'severity', 'locationText', 'nlpModelVersion']);
})->group('FR-015');

it('FR-015 H5 null labels (low confidence) stay null', function () {
    Http::fake(['ai.test/extract' => Http::response(s8ExtractOk([
        'type' => ['label' => null, 'confidence' => 0.31],
        'severity' => ['label' => null, 'confidence' => 0.2],
        'location_text' => null,
    ]))]);

    $result = s8Gateway()->extract('x', s8Deadline($this->clock, 15), ExtractSource::Text);

    expect($result->typeSlug)->toBeNull()->and($result->severity)->toBeNull()->and($result->locationText)->toBeNull();
})->group('FR-015');

it('FR-015 L-6 a location span over 255 characters becomes null, never truncated', function () {
    Http::fake(['ai.test/extract' => Http::response(s8ExtractOk(['location_text' => str_repeat('م', 256)]))]);

    expect(s8Gateway()->extract('x', s8Deadline($this->clock, 15), ExtractSource::Text)->locationText)->toBeNull();
})->group('FR-015');

// ---- ERR-MAP ------------------------------------------------------------------------------------

it('FR-013 input_too_long on text stays a 422 on input_text, before inference, and is not retried', function () {
    Http::fake(['ai.test/extract' => Http::response(['code' => 'input_too_long'], 422)]);

    expect(fn () => s8Gateway()->extract(S8_SECRET_TEXT, s8Deadline($this->clock, 15), ExtractSource::Text))
        ->toThrow(AiInputTooLong::class);
    Http::assertSentCount(1);
})->group('FR-013');

it('FR-014 input_too_long on a transcript is unavailable, counted, not retried, logged without text', function () {
    Log::spy();
    Http::fake(['ai.test/extract' => Http::response(['code' => 'input_too_long'], 422)]);

    $e = s8Unavailable(fn () => s8Gateway()->extract(S8_SECRET_TEXT, s8Deadline($this->clock, 60), ExtractSource::Transcript));

    expect($e->inferenceAttempted)->toBeTrue();
    Http::assertSentCount(1);
    Log::shouldHaveReceived('warning')->withArgs(fn (string $event, array $ctx = []) => $event === 'ai.transcript_window_limit'
        && ! str_contains(json_encode($ctx, JSON_UNESCAPED_UNICODE) ?: '', 'S8-SECRET'))->once();
})->group('FR-014');

it('FR-014 NFR-020 ai-service availability codes are unavailable and not counted', function (string $code) {
    Http::fake(['ai.test/extract' => Http::response(['code' => $code], 503)]);

    $e = s8Unavailable(fn () => s8Gateway()->extract('x', s8Deadline($this->clock, 15), ExtractSource::Text));

    expect($e->inferenceAttempted)->toBeFalse();
    Http::assertSentCount(1);
})->with(['ai_disabled', 'model_not_loaded'])->group('FR-014', 'NFR-020');

it('FR-014 inference_failed is unavailable, counted and never retried', function () {
    Http::fake(['ai.test/extract' => Http::response(['code' => 'inference_failed'], 503)]);

    $e = s8Unavailable(fn () => s8Gateway()->extract('x', s8Deadline($this->clock, 15), ExtractSource::Text));

    expect($e->inferenceAttempted)->toBeTrue();
    Http::assertSentCount(1);
})->group('FR-014');

it('FR-014 an unexpected ai-service 4xx is unavailable, not counted and logged as ai.protocol_error with the status only', function (int $status) {
    Log::spy();
    Http::fake(['ai.test/extract' => Http::response(['code' => 'whatever', 'detail' => S8_SECRET_TEXT], $status)]);

    $e = s8Unavailable(fn () => s8Gateway()->extract(S8_SECRET_TEXT, s8Deadline($this->clock, 15), ExtractSource::Text));

    expect($e->inferenceAttempted)->toBeFalse();
    Log::shouldHaveReceived('error')->withArgs(fn (string $event, array $ctx = []) => $event === 'ai.protocol_error'
        && ($ctx['status'] ?? null) === $status
        && ! str_contains(json_encode($ctx, JSON_UNESCAPED_UNICODE) ?: '', 'S8-SECRET'))->once();
})->with([400, 401, 403, 404, 418])->group('FR-014');

it('FR-014 a 2xx body that fails the internal schema is unavailable and counted', function (array $body) {
    Log::spy();
    Http::fake(['ai.test/extract' => Http::response($body)]);

    $e = s8Unavailable(fn () => s8Gateway()->extract('x', s8Deadline($this->clock, 15), ExtractSource::Text));

    expect($e->inferenceAttempted)->toBeTrue();
    Log::shouldHaveReceived('error')->withArgs(fn (string $event) => $event === 'ai.protocol_error')->once();
})->with([
    'unknown slug' => [s8ExtractOk(['type' => ['label' => 'security', 'confidence' => 0.9]])],
    'sos slug' => [s8ExtractOk(['type' => ['label' => 'sos', 'confidence' => 0.9]])],
    'bad severity' => [s8ExtractOk(['severity' => ['label' => 'extreme', 'confidence' => 0.9]])],
    'no model version' => [s8ExtractOk(['nlp_model_version' => ''])],
    'model version too long' => [s8ExtractOk(['nlp_model_version' => str_repeat('v', 129)])],
    'location not a string' => [s8ExtractOk(['location_text' => 12])],
    'not an object' => [['fire']],
])->group('FR-014');

it('FR-014 an unexpected 5xx from the ai-service is unavailable and counted', function () {
    Http::fake(['ai.test/extract' => Http::response('oops', 500)]);

    expect(s8Unavailable(fn () => s8Gateway()->extract('x', s8Deadline($this->clock, 15), ExtractSource::Text))->inferenceAttempted)
        ->toBeTrue();
})->group('FR-014');

it('FR-014 no_speech from /transcribe is unavailable (transcription failed) and counted', function () {
    Http::fake(['ai.test/transcribe' => Http::response(['code' => 'no_speech'], 422)]);
    $audio = s8AudioFile();

    $e = s8Unavailable(fn () => s8Gateway()->transcribe($audio, 'a.m4a', s8Deadline($this->clock, 60)));
    @unlink($audio);

    expect($e->inferenceAttempted)->toBeTrue();
})->group('FR-014');

it('FR-014 a /transcribe 2xx without a model version is a protocol error and counted', function () {
    Http::fake(['ai.test/transcribe' => Http::response(['text' => 'x'])]);
    $audio = s8AudioFile();

    $e = s8Unavailable(fn () => s8Gateway()->transcribe($audio, 'a.m4a', s8Deadline($this->clock, 60)));
    @unlink($audio);

    expect($e->inferenceAttempted)->toBeTrue();
})->group('FR-014');

// ---- Timeouts derived from the remaining deadline (§3.6) ----------------------------------------

it('NFR-003 gateway timeouts derive from the remaining deadline', function (float $remaining, string $path, float $expected) {
    $seen = [];
    Http::fake(function (Request $r, array $options) use (&$seen) {
        $seen[] = [$options['connect_timeout'] ?? null, $options['timeout'] ?? null];

        return str_ends_with($r->url(), '/extract')
            ? Http::response(s8ExtractOk())
            : Http::response(['text' => 'x', 'stt_model_version' => 'm@1/int8']);
    });
    $deadline = s8Deadline($this->clock, $remaining);

    if ($path === 'extract') {
        s8Gateway()->extract('x', $deadline, ExtractSource::Text);
    } else {
        $audio = s8AudioFile();
        s8Gateway()->transcribe($audio, 'a.m4a', $deadline);
        @unlink($audio);
    }

    expect($seen)->toHaveCount(1)
        ->and((float) $seen[0][0])->toBe(1.0)
        ->and((float) $seen[0][1])->toEqualWithDelta($expected, 0.001);
})->with([
    'extract, full budget' => [15, 'extract', 6.0],
    'extract, little left' => [5, 'extract', 3.0],
    'transcribe, full budget' => [60, 'transcribe', 40.0],
    'transcribe, little left' => [30, 'transcribe', 28.0],
])->group('NFR-003');

it('NFR-003 no call is made when less than one second would remain for it', function (string $path) {
    Http::fake();
    $deadline = s8Deadline($this->clock, 2.9);

    $audio = s8AudioFile();
    $e = s8Unavailable(fn () => $path === 'extract'
        ? s8Gateway()->extract('x', $deadline, ExtractSource::Text)
        : s8Gateway()->transcribe($audio, 'a.m4a', $deadline));
    @unlink($audio);

    expect($e->inferenceAttempted)->toBeFalse();
    Http::assertNothingSent();
})->with(['extract', 'transcribe'])->group('NFR-003');

// ---- Extraction retry eligibility (§3.6) --------------------------------------------------------

it('NFR-003 extract retries once after a connect-phase failure when at least 8 seconds are left', function (Closure $failure) {
    $calls = 0;
    $seen = [];
    Http::fake(function (Request $r, array $options) use (&$calls, &$seen, $failure) {
        $seen[] = $options['timeout'] ?? null;

        return ++$calls === 1 ? $failure($r) : Http::response(s8ExtractOk());
    });

    $result = s8Gateway()->extract('x', s8Deadline($this->clock, 15), ExtractSource::Text);

    expect($result->typeSlug)->toBe('fire')->and($calls)->toBe(2)
        ->and((float) $seen[1])->toBe(6.0);
})->with([
    'refused or unresolved' => [fn (Request $r) => s8TransportFailure(ConnectException::class)($r)],
    'connect timeout' => [fn (Request $r) => s8TransportFailure(ConnectTimeoutException::class)($r)],
    'laravel failedConnection' => [fn (Request $r) => Http::failedConnection()($r)],
])->group('NFR-003');

it('NFR-003 two connect-phase failures are unavailable and not counted', function () {
    Http::fake(fn (Request $r) => s8TransportFailure(ConnectException::class)($r));

    $e = s8Unavailable(fn () => s8Gateway()->extract('x', s8Deadline($this->clock, 15), ExtractSource::Text));

    expect($e->inferenceAttempted)->toBeFalse();
    Http::assertSentCount(2);
})->group('NFR-003');

it('NFR-003 extract retries once after a busy reply within one second', function () {
    $calls = 0;
    Http::fake(function () use (&$calls) {
        if (++$calls === 1) {
            $this->clock->advanceMs(900);

            return Http::response(['code' => 'busy'], 503);
        }

        return Http::response(s8ExtractOk());
    });

    expect(s8Gateway()->extract('x', s8Deadline($this->clock, 15), ExtractSource::Text)->typeSlug)->toBe('fire')
        ->and($calls)->toBe(2);
})->group('NFR-003');

it('NFR-003 a busy reply later than one second is not retried and not counted', function () {
    Http::fake(function () {
        $this->clock->advanceMs(1_200);

        return Http::response(['code' => 'busy'], 503);
    });

    $e = s8Unavailable(fn () => s8Gateway()->extract('x', s8Deadline($this->clock, 15), ExtractSource::Text));

    expect($e->inferenceAttempted)->toBeFalse();
    Http::assertSentCount(1);
})->group('NFR-003');

it('NFR-003 no retry when less than 8 seconds are left', function () {
    Http::fake(fn () => Http::response(['code' => 'busy'], 503));

    s8Unavailable(fn () => s8Gateway()->extract('x', s8Deadline($this->clock, 7.5), ExtractSource::Text));

    Http::assertSentCount(1);
})->group('NFR-003');

it('NFR-003 no retry after a read timeout or a reset after send, and both are counted', function (Closure $failure) {
    // Counted here: Laravel records a rejected request only for connection errors.
    $calls = 0;
    Http::fake(function (Request $r) use ($failure, &$calls) {
        $calls++;

        return $failure($r);
    });

    $e = s8Unavailable(fn () => s8Gateway()->extract('x', s8Deadline($this->clock, 15), ExtractSource::Text));

    expect($e->inferenceAttempted)->toBeTrue()->and($calls)->toBe(1);
})->with([
    'read timeout before headers' => [fn (Request $r) => s8TransportFailure(NetworkTimeoutException::class)($r)],
    'reset after send' => [fn (Request $r) => s8TransportFailure(NetworkException::class)($r)],
])->group('NFR-003');

it('NFR-003 transcription is never retried, even after a connect-phase failure', function () {
    Http::fake(fn (Request $r) => s8TransportFailure(ConnectException::class)($r));
    $audio = s8AudioFile();

    $e = s8Unavailable(fn () => s8Gateway()->transcribe($audio, 'a.m4a', s8Deadline($this->clock, 60)));
    @unlink($audio);

    expect($e->inferenceAttempted)->toBeFalse();
    Http::assertSentCount(1);
})->group('NFR-003');

// ---- Logs ---------------------------------------------------------------------------------------

it('FR-018 H6 the gateway never logs the text, the transcript or the ai-service body', function () {
    $logged = [];
    Log::listen(function ($message) use (&$logged) {
        $logged[] = json_encode([$message->message, $message->context], JSON_UNESCAPED_UNICODE);
    });
    Http::fake([
        'ai.test/extract' => Http::sequence()
            ->push(['code' => 'whatever', 'echo' => S8_SECRET_TEXT], 400)
            ->push(['type' => S8_SECRET_TEXT], 200)
            ->push(['code' => 'input_too_long'], 422),
        'ai.test/transcribe' => Http::response(['text' => S8_SECRET_TEXT, 'stt_model_version' => 'm@1/int8']),
    ]);

    foreach ([ExtractSource::Text, ExtractSource::Text, ExtractSource::Transcript] as $source) {
        try {
            s8Gateway()->extract(S8_SECRET_TEXT, s8Deadline($this->clock, 15), $source);
        } catch (Throwable) {
        }
    }
    $audio = s8AudioFile();
    s8Gateway()->transcribe($audio, 'a.m4a', s8Deadline($this->clock, 60));
    @unlink($audio);

    expect($logged)->not->toBeEmpty();
    foreach ($logged as $line) {
        expect($line)->not->toContain('S8-SECRET');
    }
})->group('FR-018', 'NFR-014');
