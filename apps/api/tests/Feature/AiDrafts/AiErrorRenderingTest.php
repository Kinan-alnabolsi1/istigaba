<?php

use App\Modules\AiDrafts\Exceptions\AiComponentUnavailable;
use App\Modules\AiDrafts\Exceptions\AiInputTooLong;
use App\Support\Exceptions\ErrorRenderer;
use App\Support\Logging\RedactionProcessor;
use App\Support\RequestId\RequestId;
use Monolog\Level;
use Monolog\LogRecord;

it('FR-014 NFR-020 AI unavailability renders 503 ai_component_unavailable with fallback manual_report', function (string $locale) {
    app()->setLocale($locale);
    RequestId::set('req-s8-503');

    $response = ErrorRenderer::render(new AiComponentUnavailable(inferenceAttempted: true, reason: 'inference_failed'));

    expect($response->getStatusCode())->toBe(503)
        ->and($response->getData(true))->toBe([
            'code' => 'ai_component_unavailable',
            'message' => trans('errors.ai_component_unavailable', [], $locale),
            'request_id' => 'req-s8-503',
            'fallback' => 'manual_report',
        ])
        ->and($response->getData(true)['message'])->not->toBe('errors.ai_component_unavailable');
})->with(['ar', 'en'])->group('FR-014', 'NFR-020', 'NFR-022');

it('FR-014 the internal unavailability reason is never rendered', function () {
    $body = json_encode(ErrorRenderer::render(new AiComponentUnavailable(inferenceAttempted: false, reason: 'protocol_error'))->getData(true));

    expect($body)->not->toContain('protocol_error')->not->toContain('inference');
})->group('FR-014');

it('FR-013 input_too_long renders 422 with a localized field error on input_text and no fallback', function (string $locale) {
    app()->setLocale($locale);
    RequestId::set('req-s8-422');

    $body = ErrorRenderer::render(new AiInputTooLong)->getData(true);

    expect($body['code'])->toBe('input_too_long')
        ->and($body['message'])->toBe(trans('errors.input_too_long', [], $locale))
        ->and($body['message'])->not->toBe('errors.input_too_long')
        ->and($body['errors'])->toBe(['input_text' => [trans('errors.input_too_long', [], $locale)]])
        ->and($body)->not->toHaveKey('fallback');
})->with(['ar', 'en'])->group('FR-013', 'NFR-022');

it('H6 NFR-014 source text, descriptions, transcripts and AI bodies are redacted from log context', function () {
    $record = (new RedactionProcessor)(new LogRecord(new DateTimeImmutable, 't', Level::Info, 'ai.event', [
        'text' => 'S8-SECRET',
        'input_text' => 'S8-SECRET',
        'source_text' => 'S8-SECRET',
        'transcript' => 'S8-SECRET',
        'extracted_description' => 'S8-SECRET',
        'response_body' => ['type' => 'S8-SECRET'],
        'context' => 'kept',
        'status' => 503,
    ]));

    expect(json_encode($record->context))->not->toContain('S8-SECRET')
        ->and($record->context['context'])->toBe('kept')
        ->and($record->context['status'])->toBe(503);
})->group('NFR-012', 'NFR-014');
