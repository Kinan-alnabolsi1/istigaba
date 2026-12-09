<?php

use App\Support\Idempotency\IdempotencyStore;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\RateLimiter;

const LIMITER_KEY = '3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f';

function sosLimitRequest(?string $key): Request
{
    $request = Request::create('/api/v1/me/reports/sos', 'POST');
    if ($key !== null) {
        $request->headers->set('Idempotency-Key', $key);
    }
    $user = Mockery::mock(Authenticatable::class);
    $user->shouldReceive('getAuthIdentifier')->andReturn('user-a');
    $request->setUserResolver(fn () => $user);

    return $request;
}

beforeEach(fn () => Cache::flush());

it('FR-006 NFR-011 a new SOS is limited to 3 per minute and 10 per hour per user', function () {
    $limits = RateLimiter::limiter('sos')(sosLimitRequest(LIMITER_KEY));

    expect($limits)->toBeArray()->toHaveCount(2)
        ->and($limits[0]->maxAttempts)->toBe(3)->and($limits[0]->decaySeconds)->toBe(60)
        ->and($limits[0]->key)->toBe('min:user:user-a')
        ->and($limits[1]->maxAttempts)->toBe(10)->and($limits[1]->decaySeconds)->toBe(3600)
        ->and($limits[1]->key)->toBe('hour:user:user-a');
})->group('FR-006', 'NFR-011');

it('FR-006 NFR-011 D-10 a replay of a stored key is not counted', function () {
    app(IdempotencyStore::class)->remember('sos', 'user-a', LIMITER_KEY, 'report-1');

    expect(RateLimiter::limiter('sos')(sosLimitRequest(LIMITER_KEY)))->toEqual(Limit::none())
        ->and(RateLimiter::limiter('sos')(sosLimitRequest(null)))->toBeArray()
        ->and(RateLimiter::limiter('sos')(sosLimitRequest('not-a-uuid')))->toBeArray();
})->group('FR-006', 'NFR-011', 'D-10');
