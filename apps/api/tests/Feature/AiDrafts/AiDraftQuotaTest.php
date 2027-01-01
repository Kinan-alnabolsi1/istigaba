<?php

use App\Modules\AiDrafts\Exceptions\AiComponentUnavailable;
use App\Modules\AiDrafts\Exceptions\AiInputTooLong;
use App\Modules\AiDrafts\Quota\AiDraftQuota;
use App\Support\Exceptions\ErrorRenderer;
use App\Support\RateLimiting\ReportQuota;
use App\Support\RequestId\RequestId;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Support\Facades\RateLimiter;

/*
| S8 A4 quota accounting (plan §3.7, A-6, R-RL): draft processing draws on the citizen report allowance. Only
| requests in which inference ran or may have run are counted: a hit is reserved just before the AI
| call and released when the call ends without inference.
*/

beforeEach(function () {
    config(['rate-limits.report.per_hour' => 3]);
    $this->user = 'user-'.bin2hex(random_bytes(6));
    $this->quota = app(AiDraftQuota::class);
});

function s8Spend(AiDraftQuota $quota, string $user, Closure $dispatch): mixed
{
    try {
        return $quota->run($user, $dispatch);
    } catch (Throwable $e) {
        return $e;
    }
}

it('NFR-011 a successful AI call is counted', function () {
    expect(s8Spend($this->quota, $this->user, fn () => 'ok'))->toBe('ok')
        ->and($this->quota->used($this->user))->toBe(1);
})->group('NFR-011');

it('NFR-011 a failure after inference ran or may have run is counted', function () {
    s8Spend($this->quota, $this->user, fn () => throw new AiComponentUnavailable(inferenceAttempted: true, reason: 'inference_failed'));
    s8Spend($this->quota, $this->user, fn () => throw new RuntimeException('draft write failed after a valid AI response'));

    expect($this->quota->used($this->user))->toBe(2);
})->group('NFR-011');

it('NFR-011 a failure without inference releases the reserved hit', function () {
    s8Spend($this->quota, $this->user, fn () => throw new AiComponentUnavailable(inferenceAttempted: false, reason: 'busy'));
    s8Spend($this->quota, $this->user, fn () => throw new AiInputTooLong);

    expect($this->quota->used($this->user))->toBe(0);
})->group('NFR-011');

it('NFR-011 the limit is checked before any dispatch and answers 429 rate_limited with Retry-After', function () {
    foreach (range(1, 3) as $_) {
        s8Spend($this->quota, $this->user, fn () => 'ok');
    }
    $called = false;

    $e = s8Spend($this->quota, $this->user, function () use (&$called) {
        $called = true;

        return 'ok';
    });

    expect($called)->toBeFalse()
        ->and($e)->toBeInstanceOf(ThrottleRequestsException::class)
        ->and($this->quota->used($this->user))->toBe(3);
    RequestId::set('req-s8-q');
    $response = ErrorRenderer::render($e);
    expect($response->getStatusCode())->toBe(429)
        ->and($response->getData(true)['code'])->toBe('rate_limited')
        ->and((int) $response->headers->get('Retry-After'))->toBeGreaterThan(0);
})->group('NFR-011');

it('NFR-011 a reservation over the limit (concurrent requests) is released and answered with 429', function () {
    // Two requests both passed the early check; the second reservation would exceed the limit.
    foreach (range(1, 2) as $_) {
        s8Spend($this->quota, $this->user, fn () => 'ok');
    }
    RateLimiter::increment(ReportQuota::key('hour', $this->user), 3600); // a parallel reservation landed first

    $e = s8Spend($this->quota, $this->user, fn () => 'ok');

    expect($e)->toBeInstanceOf(ThrottleRequestsException::class)
        ->and($this->quota->used($this->user))->toBe(3);
})->group('NFR-011');

it('NFR-011 quotas are per user', function () {
    s8Spend($this->quota, $this->user, fn () => 'ok');

    expect($this->quota->used('someone-else'))->toBe(0);
})->group('NFR-011');
