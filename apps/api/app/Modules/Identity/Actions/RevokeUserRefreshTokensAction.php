<?php

namespace App\Modules\Identity\Actions;

use App\Modules\Identity\Models\RefreshToken;

/**
 * Revokes every open refresh token of a user (password change, deactivation, role or unit change).
 * Runs inside the caller's transaction. Access tokens need no revocation here: every request re-reads
 * the role, permissions and `is_active` (UserAccessQuery), so they act with the new state at once.
 */
final class RevokeUserRefreshTokensAction
{
    /** @return int the number of tokens revoked */
    public function handle(string $userId): int
    {
        return RefreshToken::query()->where('user_id', $userId)->whereNull('revoked_at')->update(['revoked_at' => now()]);
    }
}
