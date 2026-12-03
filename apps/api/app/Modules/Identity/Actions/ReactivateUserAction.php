<?php

namespace App\Modules\Identity\Actions;

use App\Modules\Audit\Actions\RecordAuditEntryAction;
use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\Enums\AuditAction;
use App\Modules\Identity\DTOs\AdminUserData;
use App\Modules\Identity\DTOs\RequestContextData;
use App\Modules\Identity\Models\User;
use App\Modules\Identity\Queries\AdminUserQuery;
use App\Support\Exceptions\InvalidStateTransition;
use Illuminate\Support\Facades\DB;

/**
 * reactivateUser (FR-034): `is_active = true` and a `user.enable` row. Tokens revoked on deactivation stay
 * revoked; the user signs in again. Already active: 409 `invalid_state_transition`.
 */
final class ReactivateUserAction
{
    public function __construct(
        private readonly AdminUserQuery $users,
        private readonly RecordAuditEntryAction $audit,
    ) {}

    public function handle(string $userId, string $actorId, RequestContextData $context): AdminUserData
    {
        DB::transaction(function () use ($userId, $actorId, $context): void {
            $user = User::query()->whereKey($userId)->lockForUpdate()->firstOrFail();
            if ($user->is_active) {
                throw new InvalidStateTransition;
            }

            $user->forceFill(['is_active' => true])->save();

            $this->audit->handle(new AuditEntryData(
                action: AuditAction::UserEnable,
                entityType: 'user',
                entityId: $userId,
                actorId: $actorId,
                oldValue: ['is_active' => false],
                newValue: ['is_active' => true],
                ipAddress: $context->ipAddress,
            ));
        });

        return $this->users->find($userId) ?? throw new \LogicException('Reactivated user not found.');
    }
}
