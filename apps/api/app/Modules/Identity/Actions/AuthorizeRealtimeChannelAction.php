<?php

namespace App\Modules\Identity\Actions;

use App\Modules\Identity\Models\Role;
use App\Modules\Identity\Queries\UserAccessQuery;

/**
 * Private channel subscriptions (REALTIME_EVENTS §1, S6-D6), with the same RBAC and `is_active` rules as REST,
 * read fresh on every subscription. Administrators get no operational channel (D-21b).
 */
final readonly class AuthorizeRealtimeChannelAction
{
    public function __construct(private UserAccessQuery $access) {}

    /** `private-operations`: an active Dispatcher holding `report.view`. */
    public function operations(string $userId): bool
    {
        $access = $this->access->find($userId);

        return $access !== null && $access->isActive && $access->role === Role::DISPATCHER && $access->can('report.view');
    }

    /** `private-user.{id}`: that active user only, any role (N-G7). */
    public function user(string $userId, string $channelUserId): bool
    {
        $access = $this->access->find($userId);

        return $access !== null && $access->isActive && hash_equals($userId, $channelUserId);
    }

    /** `private-field-unit.{id}`: an active representative of that unit (events from S7). */
    public function fieldUnit(string $userId, string $channelUnitId): bool
    {
        $access = $this->access->find($userId);
        if ($access === null || ! $access->isActive || $access->role !== Role::FIELD_UNIT_REPRESENTATIVE || ! $access->can('assignment.view_own')) {
            return false;
        }
        $unit = $this->access->fieldUnitId($userId);

        return $unit !== null && ctype_digit($channelUnitId) && (string) $unit === $channelUnitId;
    }
}
