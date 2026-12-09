<?php

namespace App\Support\Idempotency;

use Illuminate\Support\Facades\Cache;

/**
 * `Idempotency-Key` store for critical creations (D-10, S5 Q2). Keys are scoped per operation and per
 * user. Only the created resource id is cached, after the creation returned (its transaction has
 * committed), so a failed creation leaves the key free. Parallel requests with one key serialize on a
 * cache lock; a request that cannot get it in time throws LockTimeoutException (500, the client retries).
 */
final class IdempotencyStore
{
    public function find(string $scope, string $userId, string $key): ?string
    {
        $id = Cache::get($this->cacheKey($scope, $userId, $key));

        return is_string($id) ? $id : null;
    }

    public function remember(string $scope, string $userId, string $key, string $id): void
    {
        Cache::put($this->cacheKey($scope, $userId, $key), $id, now()->addHours($this->config('ttl_hours')));
    }

    /**
     * Runs $create at most once per (scope, user, key) while the key is remembered.
     *
     * @param  callable(): string  $create  returns the created resource id
     * @return array{0: string, 1: bool} the resource id and whether this call was a replay
     */
    public function once(string $scope, string $userId, string $key, callable $create): array
    {
        $cacheKey = $this->cacheKey($scope, $userId, $key);

        return Cache::lock("{$cacheKey}:lock", $this->config('lock_seconds'))
            ->block($this->config('lock_wait_seconds'), function () use ($scope, $userId, $key, $create): array {
                $stored = $this->find($scope, $userId, $key);
                if ($stored !== null) {
                    return [$stored, true];
                }

                $id = $create();
                $this->remember($scope, $userId, $key, $id);

                return [$id, false];
            });
    }

    private function cacheKey(string $scope, string $userId, string $key): string
    {
        return 'idempotency:'.$scope.':'.$userId.':'.strtolower($key);
    }

    private function config(string $name): int
    {
        return (int) config("idempotency.{$name}");
    }
}
