<?php

namespace App\Modules\Identity\Actions;

use App\Modules\Identity\DTOs\AdminUserData;
use App\Modules\Identity\Models\User;
use App\Modules\Identity\Queries\AdminUserQuery;
use Illuminate\Database\Eloquent\ModelNotFoundException;

/** getUser (FR-034): one user's `UserAdmin` projection, or 404. */
final class GetUserAction
{
    public function __construct(private readonly AdminUserQuery $users) {}

    public function handle(string $userId): AdminUserData
    {
        return $this->users->find($userId)
            ?? throw (new ModelNotFoundException)->setModel(User::class, [$userId]);
    }
}
