<?php

namespace App\Modules\Identity\Actions;

use App\Modules\Identity\DTOs\AdminUserData;
use App\Modules\Identity\DTOs\UserListFilterData;
use App\Modules\Identity\Queries\AdminUserQuery;
use Illuminate\Pagination\LengthAwarePaginator;

/** listUsers (FR-034): every role, oldest first, filtered and paginated. */
final class ListUsersAction
{
    public function __construct(private readonly AdminUserQuery $users) {}

    /** @return LengthAwarePaginator<int, AdminUserData> */
    public function handle(UserListFilterData $filter): LengthAwarePaginator
    {
        return $this->users->paginate($filter);
    }
}
