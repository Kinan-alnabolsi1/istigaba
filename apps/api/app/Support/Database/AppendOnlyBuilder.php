<?php

namespace App\Support\Database;

use Illuminate\Database\Eloquent\Builder;
use LogicException;

/**
 * Query builder for append-only rows (H4): every bulk write other than insert throws. Model-level only;
 * there is no DB trigger (accepted risk, docs/plans/S2.md §11).
 *
 * @template TModel of \Illuminate\Database\Eloquent\Model
 *
 * @extends Builder<TModel>
 */
final class AppendOnlyBuilder extends Builder
{
    /** @param array<mixed> $values */
    public function update(array $values): int
    {
        throw self::refused('update');
    }

    public function delete(): mixed
    {
        throw self::refused('delete');
    }

    public function forceDelete(): mixed
    {
        throw self::refused('forceDelete');
    }

    /**
     * @param  array<mixed>  $values
     * @param  array<mixed>|string  $uniqueBy
     * @param  array<mixed>|null  $update
     */
    public function upsert(array $values, $uniqueBy, $update = null): int
    {
        throw self::refused('upsert');
    }

    /** @param array<mixed> $extra */
    public function increment($column, $amount = 1, array $extra = []): int
    {
        throw self::refused('increment');
    }

    /** @param array<mixed> $extra */
    public function decrement($column, $amount = 1, array $extra = []): int
    {
        throw self::refused('decrement');
    }

    private static function refused(string $operation): LogicException
    {
        return new LogicException("Audit rows are append-only: {$operation} is not allowed (H4).");
    }
}
