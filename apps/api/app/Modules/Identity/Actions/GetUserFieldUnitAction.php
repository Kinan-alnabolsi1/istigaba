<?php

namespace App\Modules\Identity\Actions;

use App\Modules\Identity\Queries\UserAccessQuery;

/** The field unit a user belongs to, or null (S7: every `/field/*` operation is scoped to it). */
final readonly class GetUserFieldUnitAction
{
    public function __construct(private UserAccessQuery $access) {}

    public function handle(string $userId): ?int
    {
        return $this->access->fieldUnitId($userId);
    }
}
