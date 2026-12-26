<?php

namespace App\Modules\Identity\Actions;

use App\Modules\Identity\Models\RefreshToken;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class PurgeRefreshTokensAction
{
    private const BATCH = 500;

    public function handle(): int
    {
        // Revocation ends the session early. Keep recently rotated hashes for reuse detection.
        $cutoff = CarbonImmutable::now()->subDays(30);
        $total = 0;

        do {
            $deleted = DB::transaction(static function () use ($cutoff): int {
                $ids = RefreshToken::query()
                    ->whereRaw('COALESCE(revoked_at, expires_at) < ?', [$cutoff])
                    ->orderBy('id')
                    ->limit(self::BATCH)
                    ->lock('FOR UPDATE SKIP LOCKED')
                    ->pluck('id');

                return $ids->isEmpty() ? 0 : RefreshToken::query()->whereIn('id', $ids)->delete();
            });
            $total += $deleted;
        } while ($deleted === self::BATCH);

        return $total;
    }
}
