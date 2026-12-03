<?php

namespace App\Modules\Identity\Actions;

use App\Modules\Audit\Actions\RecordAuditEntryAction;
use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\Enums\AuditAction;
use App\Modules\Identity\DTOs\AdminUserData;
use App\Modules\Identity\DTOs\RequestContextData;
use App\Modules\Identity\Exceptions\CannotModifySelf;
use App\Modules\Identity\Models\User;
use App\Modules\Identity\Queries\AdminUserQuery;
use App\Support\Exceptions\InvalidStateTransition;
use Illuminate\Support\Facades\DB;

/**
 * deactivateUser (FR-034): `is_active = false`, every refresh token revoked and a `user.disable` row, in
 * one transaction. The next request with any of the user's access tokens is refused (EnsureRole reads
 * `is_active` per request). Yourself: 409 `cannot_modify_self`; already inactive: 409 `invalid_state_transition`.
 */
final class DeactivateUserAction
{
    public function __construct(
        private readonly AdminUserQuery $users,
        private readonly RecordAuditEntryAction $audit,
        private readonly RevokeUserRefreshTokensAction $revokeTokens,
    ) {}

    public function handle(string $userId, string $actorId, RequestContextData $context): AdminUserData
    {
        if ($userId === $actorId) {
            throw new CannotModifySelf;
        }

        DB::transaction(function () use ($userId, $actorId, $context): void {
            $user = User::query()->whereKey($userId)->lockForUpdate()->firstOrFail();
            if (! $user->is_active) {
                throw new InvalidStateTransition;
            }

            $user->forceFill(['is_active' => false])->save();
            $revoked = $this->revokeTokens->handle($userId);

            $this->audit->handle(new AuditEntryData(
                action: AuditAction::UserDisable,
                entityType: 'user',
                entityId: $userId,
                actorId: $actorId,
                oldValue: ['is_active' => true],
                newValue: ['is_active' => false, 'refresh_tokens_revoked' => $revoked],
                ipAddress: $context->ipAddress,
            ));
        });

        return $this->users->find($userId) ?? throw new \LogicException('Deactivated user not found.');
    }
}
