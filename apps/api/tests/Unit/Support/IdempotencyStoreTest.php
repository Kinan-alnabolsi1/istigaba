<?php

use App\Support\Idempotency\IdempotencyStore;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Support\Facades\Cache;

const STORE_KEY = '0f8e2b7c-1a2d-4e5f-8a9b-0c1d2e3f4a5b';

beforeEach(function () {
    Cache::flush();
    $this->store = app(IdempotencyStore::class);
});

it('D-10 FR-006 once() runs the creation once and replays the stored id', function () {
    $calls = 0;
    $create = function () use (&$calls): string {
        $calls++;

        return 'report-1';
    };

    expect($this->store->once('sos', 'user-a', STORE_KEY, $create))->toBe(['report-1', false])
        ->and($this->store->once('sos', 'user-a', STORE_KEY, $create))->toBe(['report-1', true])
        ->and($calls)->toBe(1)
        ->and($this->store->find('sos', 'user-a', STORE_KEY))->toBe('report-1');
})->group('FR-006', 'D-10');

it('D-10 FR-006 an exception in the creation stores nothing and the key can be used again', function () {
    expect(fn () => $this->store->once('sos', 'user-a', STORE_KEY, fn (): string => throw new RuntimeException('db down')))
        ->toThrow(RuntimeException::class);

    expect($this->store->find('sos', 'user-a', STORE_KEY))->toBeNull()
        ->and($this->store->once('sos', 'user-a', STORE_KEY, fn (): string => 'report-2'))->toBe(['report-2', false]);
})->group('FR-006', 'D-10');

it('D-10 FR-006 keys are scoped by scope and by user', function () {
    $this->store->once('sos', 'user-a', STORE_KEY, fn (): string => 'report-a');

    expect($this->store->find('sos', 'user-b', STORE_KEY))->toBeNull()
        ->and($this->store->find('other', 'user-a', STORE_KEY))->toBeNull()
        ->and($this->store->once('sos', 'user-b', STORE_KEY, fn (): string => 'report-b'))->toBe(['report-b', false]);
})->group('FR-006', 'D-10');

it('D-10 FR-006 key case does not matter', function () {
    $this->store->once('sos', 'user-a', strtoupper(STORE_KEY), fn (): string => 'report-1');

    expect($this->store->find('sos', 'user-a', STORE_KEY))->toBe('report-1');
})->group('FR-006', 'D-10');

it('D-10 FR-006 H6 the cache holds only the resource id', function () {
    $this->store->once('sos', 'user-a', STORE_KEY, fn (): string => 'report-1');

    expect(Cache::get('idempotency:sos:user-a:'.STORE_KEY))->toBe('report-1');
})->group('FR-006', 'D-10');

it('D-10 FR-006 a key is forgotten after the configured TTL', function () {
    config(['idempotency.ttl_hours' => 24]);
    $this->store->once('sos', 'user-a', STORE_KEY, fn (): string => 'report-1');

    $this->travel(24)->hours();
    $this->travel(1)->seconds();

    expect($this->store->find('sos', 'user-a', STORE_KEY))->toBeNull();
})->group('FR-006', 'D-10');

it('D-10 FR-006 a request that cannot get the lock in time fails without creating', function () {
    config(['idempotency.lock_wait_seconds' => 0]);
    $held = Cache::lock('idempotency:sos:user-a:'.STORE_KEY.':lock', 15);
    expect($held->get())->toBeTrue();
    $calls = 0;

    expect(fn () => $this->store->once('sos', 'user-a', STORE_KEY, function () use (&$calls): string {
        $calls++;

        return 'report-1';
    }))->toThrow(LockTimeoutException::class);

    expect($calls)->toBe(0);
    $held->release();
})->group('FR-006', 'D-10');
