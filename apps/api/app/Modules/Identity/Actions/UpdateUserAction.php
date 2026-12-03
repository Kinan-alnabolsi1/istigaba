<?php

namespace App\Modules\Identity\Actions;

use App\Modules\Audit\Actions\RecordAuditEntryAction;
use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\Enums\AuditAction;
use App\Modules\Identity\DTOs\AdminUserData;
use App\Modules\Identity\DTOs\RequestContextData;
use App\Modules\Identity\DTOs\UpdateUserData;
use App\Modules\Identity\Exceptions\CannotModifySelf;
use App\Modules\Identity\Exceptions\DuplicateAccount;
use App\Modules\Identity\Models\Role;
use App\Modules\Identity\Models\User;
use App\Modules\Identity\Queries\AdminUserQuery;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

/**
 * updateUser (FR-034): name, email, phone, role, field unit. The resulting role/unit pair must satisfy the
 * `field_unit_id` rule (422, S2 Q8). Changing your own role or unit is 409 `cannot_modify_self` (Q7). A
 * role or unit change revokes the user's refresh tokens. Audited as `user.update`: role and unit values,
 * and only the NAMES of changed personal fields (Q6, H6).
 */
final class UpdateUserAction
{
    private const PERSONAL_FIELDS = ['full_name', 'email', 'phone'];

    public function __construct(
        private readonly AdminUserQuery $users,
        private readonly RecordAuditEntryAction $audit,
        private readonly RevokeUserRefreshTokensAction $revokeTokens,
    ) {}

    public function handle(string $userId, UpdateUserData $data, string $actorId, RequestContextData $context): AdminUserData
    {
        User::query()->whereKey($userId)->firstOrFail();

        $changes = $data->changes;
        if ($userId === $actorId && (array_key_exists('role_id', $changes) || array_key_exists('field_unit_id', $changes))) {
            throw new CannotModifySelf;
        }
        if (array_key_exists('email', $changes)) {
            $changes['email'] = RegisterCitizenAction::normalizeEmail($changes['email']);
        }
        RegisterCitizenAction::ensureUnique($changes['email'] ?? null, $changes['phone'] ?? null, $userId);

        try {
            DB::transaction(function () use ($userId, $changes, $actorId, $context): void {
                $user = User::query()->whereKey($userId)->lockForUpdate()->firstOrFail();
                $oldRoleId = $user->role_id;
                $oldUnitId = $user->field_unit_id;
                $newRoleId = $changes['role_id'] ?? $oldRoleId;
                $newUnitId = array_key_exists('field_unit_id', $changes) ? $changes['field_unit_id'] : $oldUnitId;

                $roleNames = Role::query()->whereKey([$oldRoleId, $newRoleId])->pluck('name', 'id');
                CreateUserAction::ensureFieldUnitRule((string) $roleNames[$newRoleId], $newUnitId);

                $user->forceFill($changes)->save();

                $old = [];
                $new = [];
                if ($newRoleId !== $oldRoleId) {
                    $old['role'] = (string) $roleNames[$oldRoleId];
                    $new['role'] = (string) $roleNames[$newRoleId];
                }
                if ($newUnitId !== $oldUnitId) {
                    $old['field_unit_id'] = $oldUnitId;
                    $new['field_unit_id'] = $newUnitId;
                }
                if ($old !== []) {
                    $this->revokeTokens->handle($userId);
                }
                $fields = array_values(array_intersect(self::PERSONAL_FIELDS, array_keys($changes)));
                sort($fields);
                if ($fields !== []) {
                    $new['fields'] = $fields;
                }

                $this->audit->handle(new AuditEntryData(
                    action: AuditAction::UserUpdate,
                    entityType: 'user',
                    entityId: $userId,
                    actorId: $actorId,
                    oldValue: $old === [] ? null : $old,
                    newValue: $new === [] ? null : $new,
                    ipAddress: $context->ipAddress,
                ));
            });
        } catch (UniqueConstraintViolationException) {
            RegisterCitizenAction::ensureUnique($changes['email'] ?? null, $changes['phone'] ?? null, $userId);
            throw DuplicateAccount::email();
        }

        return $this->users->find($userId) ?? throw new \LogicException('Updated user not found.');
    }
}
