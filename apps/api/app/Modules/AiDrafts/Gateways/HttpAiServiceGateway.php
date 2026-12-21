<?php

namespace App\Modules\AiDrafts\Gateways;

use App\Modules\AiDrafts\DTOs\ExtractionData;
use App\Modules\AiDrafts\DTOs\TranscriptData;
use App\Modules\AiDrafts\Enums\ExtractSource;
use App\Modules\AiDrafts\Enums\IncidentSlug;
use App\Modules\AiDrafts\Exceptions\AiComponentUnavailable;
use App\Modules\AiDrafts\Exceptions\AiInputTooLong;
use App\Support\RequestId\RequestId;
use App\Support\Time\Deadline;
use App\Support\Time\MonotonicClock;
use Closure;
use GuzzleHttp\Exception\ConnectException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

/**
 * Laravel HTTP client implementation of the ai-service gateway (S8 A4).
 *
 * Deadlines (§3.6): connect timeout 1 s; total timeout min(cap, remaining − write reserve); no call with
 * less than 1 s left. Extraction is retried once, only after a connect-phase failure or a `busy` reply
 * within 1 s of the attempt's start, and only with ≥ 8 s left. Transcription is never retried.
 * Every outcome is classified with the §3.8 error map; logs carry event names and status codes only.
 */
final class HttpAiServiceGateway implements AiServiceGateway
{
    private const SEVERITIES = ['low', 'medium', 'high', 'critical'];

    private const MODEL_VERSION_MAX = 128;

    private const LOCATION_MAX = 255;

    /** ai-service codes that are answered before any inference runs. */
    private const NO_INFERENCE_CODES = ['ai_disabled', 'model_not_loaded', 'busy'];

    public function __construct(private readonly MonotonicClock $clock) {}

    public function transcribe(string $audioPath, Deadline $deadline): TranscriptData
    {
        $this->ensureAvailable();
        $timeout = $this->callTimeout($this->seconds('transcribe_cap_seconds'), $deadline);
        $stream = fopen($audioPath, 'rb');
        if ($stream === false) {
            throw new RuntimeException('The audio file could not be opened for transcription.');
        }
        $started = $this->clock->nowNs();
        try {
            // H3: neither the client filename nor the local path belongs in the multipart header.
            $outcome = $this->send(fn (PendingRequest $http) => $http->attach('audio', $stream, 'audio')->post('/transcribe'), $timeout);
        } finally {
            if (is_resource($stream)) {
                fclose($stream);
            }
        }

        if ($outcome instanceof Response && $outcome->successful()) {
            return $this->parseTranscript($outcome);
        }

        throw $this->classify($outcome, $started, ExtractSource::Transcript, transcribe: true)[0];
    }

    public function extract(string $text, Deadline $deadline, ExtractSource $source): ExtractionData
    {
        $this->ensureAvailable();
        for ($attempt = 1; ; $attempt++) {
            $timeout = $this->callTimeout($this->seconds('extract_cap_seconds'), $deadline);
            $started = $this->clock->nowNs();
            $outcome = $this->send(fn (PendingRequest $http) => $http->post('/extract', ['text' => $text]), $timeout);

            if ($outcome instanceof Response && $outcome->successful()) {
                return $this->parseExtraction($outcome);
            }

            [$failure, $retryable] = $this->classify($outcome, $started, $source, transcribe: false);
            if ($attempt === 1 && $retryable && $deadline->remainingSeconds() >= $this->seconds('retry_min_remaining_seconds')) {
                continue;
            }

            throw $failure;
        }
    }

    private function ensureAvailable(): void
    {
        if (! config('ai.enabled')) {
            throw new AiComponentUnavailable(inferenceAttempted: false, reason: 'assistant_disabled');
        }
        if (! is_string(config('ai.internal_key')) || config('ai.internal_key') === '') {
            Log::error('ai.not_configured');
            throw new AiComponentUnavailable(inferenceAttempted: false, reason: 'not_configured');
        }
    }

    /** min(cap, remaining − write reserve); no call with less than `min_call_seconds` left. */
    private function callTimeout(float $cap, Deadline $deadline): float
    {
        $timeout = min($cap, $deadline->remainingSeconds() - $this->seconds('write_reserve_seconds'));
        if ($timeout < $this->seconds('min_call_seconds')) {
            throw new AiComponentUnavailable(inferenceAttempted: false, reason: 'deadline');
        }

        return $timeout;
    }

    /** @param  Closure(PendingRequest): Response  $call */
    private function send(Closure $call, float $timeout): Response|Throwable
    {
        $http = Http::baseUrl(rtrim((string) config('ai.service_url'), '/'))
            ->connectTimeout($this->seconds('connect_timeout_seconds'))
            ->timeout($timeout)
            ->withoutRedirecting()
            ->acceptJson()
            ->withHeaders([
                'X-Internal-Key' => (string) config('ai.internal_key'),
                'X-Request-Id' => (string) RequestId::current(),
            ]);

        try {
            return $call($http);
        } catch (Throwable $e) {
            return $e;
        }
    }

    /**
     * The §3.8 error map for one failed attempt.
     *
     * @return array{0: AiComponentUnavailable|AiInputTooLong, 1: bool} the error and whether a retry is allowed
     */
    private function classify(Response|Throwable $outcome, int $startedNs, ExtractSource $source, bool $transcribe): array
    {
        if ($outcome instanceof Throwable) {
            return self::isConnectPhase($outcome)
                ? [new AiComponentUnavailable(inferenceAttempted: false, reason: 'connect_failed'), ! $transcribe]
                // A read timeout, a reset after the body was sent or an unknown transport error: inference may have run.
                : [new AiComponentUnavailable(inferenceAttempted: true, reason: 'transport_failed'), false];
        }

        $status = $outcome->status();
        $code = self::errorCode($outcome);

        if ($status === 422 && $code === 'input_too_long' && ! $transcribe) {
            if ($source === ExtractSource::Text) {
                return [new AiInputTooLong, false];
            }
            Log::warning('ai.transcript_window_limit');

            return [new AiComponentUnavailable(inferenceAttempted: true, reason: 'transcript_window_limit'), false];
        }
        if ($status === 422 && $code === 'no_speech' && $transcribe) {
            return [new AiComponentUnavailable(inferenceAttempted: true, reason: 'no_speech'), false];
        }
        if ($status === 503 && in_array($code, self::NO_INFERENCE_CODES, true)) {
            $earlyBusy = $code === 'busy'
                && ($this->clock->nowNs() - $startedNs) <= $this->seconds('busy_retry_window_seconds') * 1_000_000_000;

            return [new AiComponentUnavailable(inferenceAttempted: false, reason: $code), $earlyBusy && ! $transcribe];
        }
        if ($status === 503 && $code === 'inference_failed') {
            return [new AiComponentUnavailable(inferenceAttempted: true, reason: 'inference_failed'), false];
        }

        // Anything else is a protocol error: a 4xx was rejected before inference (wrong key, malformed call);
        // other statuses may have run inference.
        Log::error('ai.protocol_error', ['status' => $status]);
        $beforeInference = $status >= 400 && $status < 500;

        return [new AiComponentUnavailable(inferenceAttempted: ! $beforeInference, reason: 'protocol_error'), false];
    }

    /**
     * Guzzle 8 raises ConnectException (and its ConnectTimeoutException) only when the connection was never
     * established (resolve, refuse, connect timeout), so nothing reached the ai-service. A NetworkTimeoutException,
     * a NetworkException (reset, nothing received) or anything unknown means the request may have arrived.
     */
    private static function isConnectPhase(Throwable $e): bool
    {
        $guzzle = $e instanceof ConnectionException ? $e->getPrevious() : $e;

        return $guzzle instanceof ConnectException;
    }

    private static function errorCode(Response $response): ?string
    {
        $body = $response->json();
        if (! is_array($body)) {
            return null;
        }
        $code = $body['code'] ?? (is_array($body['detail'] ?? null) ? ($body['detail']['code'] ?? null) : null);

        return is_string($code) ? $code : null;
    }

    private function parseTranscript(Response $response): TranscriptData
    {
        $body = $response->json();
        $text = is_array($body) ? ($body['text'] ?? null) : null;
        $version = is_array($body) ? ($body['stt_model_version'] ?? null) : null;
        if (! is_string($text) || ! self::isModelVersion($version)) {
            throw $this->protocolErrorAfterInference($response);
        }

        return new TranscriptData($text, $version);
    }

    private function parseExtraction(Response $response): ExtractionData
    {
        $body = $response->json();
        if (! is_array($body) || array_is_list($body)) {
            throw $this->protocolErrorAfterInference($response);
        }
        $type = self::label($body['type'] ?? null);
        $severity = self::label($body['severity'] ?? null);
        $location = $body['location_text'] ?? null;
        $version = $body['nlp_model_version'] ?? null;

        $typeValid = $type === null || IncidentSlug::tryFrom($type) !== null;
        $severityValid = $severity === null || in_array($severity, self::SEVERITIES, true);
        if ($type === false || $severity === false || ! $typeValid || ! $severityValid
            || ($location !== null && ! is_string($location)) || ! self::isModelVersion($version)) {
            throw $this->protocolErrorAfterInference($response);
        }

        // L-6: a span the column can't hold becomes null, never a cut (and therefore changed) location.
        if (is_string($location) && mb_strlen($location) > self::LOCATION_MAX) {
            $location = null;
        }

        return new ExtractionData($type, $severity, $location, $version);
    }

    /** `{label: string|null, ...}` → the label, null, or false when malformed. */
    private static function label(mixed $value): string|false|null
    {
        if (! is_array($value) || ! array_key_exists('label', $value)) {
            return false;
        }
        $label = $value['label'];

        return $label === null || is_string($label) ? $label : false;
    }

    /** @phpstan-assert-if-true non-empty-string $value */
    private static function isModelVersion(mixed $value): bool
    {
        return is_string($value) && $value !== '' && mb_strlen($value) <= self::MODEL_VERSION_MAX;
    }

    private function protocolErrorAfterInference(Response $response): AiComponentUnavailable
    {
        Log::error('ai.protocol_error', ['status' => $response->status()]);

        return new AiComponentUnavailable(inferenceAttempted: true, reason: 'protocol_error');
    }

    private function seconds(string $key): float
    {
        $value = config("ai.{$key}");

        return is_numeric($value) ? (float) $value : throw new RuntimeException("Missing config ai.{$key}.");
    }
}
