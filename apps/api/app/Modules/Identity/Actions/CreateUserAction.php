<?php

namespace App\Modules\Identity\Actions;

use App\Modules\Audit\Actions\RecordAuditEntryAction;
use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\Enums\AuditAction;
use App\Modules\Identity\DTOs\AdminUserData;
use App\Modules\Identity\DTOs\CreateUserData;
use App\Modules\Identity\DTOs\RequestContextData;
use App\Modules\Identity\Exceptions\DuplicateAccount;
use App\Modules\Identity\Models\Role;
use App\Modules\Identity\Models\User;
use App\Modules\Identity\Queries\AdminUserQuery;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

/**
 * createUser (FR-034, FR-004): an account of any role, active, with the administrator's initial password
 * (D-07). `field_unit_id` is required for a Field Unit Representative and refused for every other role.
 * Email is stored lower-case; duplicates are 409 even when the database catches them (lost race).
 * Audited as `user.create` with role, unit and activation only: no name, email, phone or password (H6).
 */
final class CreateUserAction
{
    public function __construct(
        private readonly AdminUserQuery $users,
        private readonly RecordAuditEntryAction $audit,
    ) {}

    public function handle(CreateUserData $data, string $actorId, RequestContextData $context): AdminUserData
    {
        $roleName = (string) Role::query()->whereKey($data->roleId)->value('name');
        self::ensureFieldUnitRule($roleName, $data->fieldUnitId);

        $email = RegisterCitizenAction::normalizeEmail($data->email);
        RegisterCitizenAction::ensureUnique($email, $data->phone);

        try {
            $userId = DB::transaction(function () use ($data, $email, $roleName, $actorId, $context): string {
                $user = User::query()->create([
                    'role_id' => $data->roleId,
                    'field_unit_id' => $data->fieldUnitId,
                    'full_name' => $data->fullName,
                    'email' => $email,
                    'phone' => $data->phone,
                    'password_hash' => Hash::make($data->password),
                    'is_active' => true,
                    'location_consent' => false,
                ]);

                $this->audit->handle(new AuditEntryData(
                    action: AuditAction::UserCreate,
                    entityType: 'user',
                    entityId: $user->id,
                    actorId: $actorId,
                    newValue: ['role' => $roleName, 'field_unit_id' => $data->fieldUnitId, 'is_active' => true],
                    ipAddress: $context->ipAddress,
                ));

                return $user->id;
            });
        } catch (UniqueConstraintViolationException) {
            RegisterCitizenAction::ensureUnique($email, $data->phone);
            throw DuplicateAccount::email();
        }

        return $this->users->find($userId) ?? throw new \LogicException('Created user not found.');
    }

    /**
     * The `field_unit_id` rule of the contract and the DBML note, applied to the resulting state.
     *
     * @throws ValidationException
     */
    public static function ensureFieldUnitRule(string $roleName, ?int $fieldUnitId): void
    {
        $isRepresentative = $roleName === Role::FIELD_UNIT_REPRESENTATIVE;

        if ($isRepresentative && $fieldUnitId === null) {
            throw ValidationException::withMessages(['field_unit_id' => [(string) __('validation.field_unit_required')]]);
        }
        if (! $isRepresentative && $fieldUnitId !== null) {
            throw ValidationException::withMessages(['field_unit_id' => [(string) __('validation.field_unit_not_allowed')]]);
        }
    }
}
