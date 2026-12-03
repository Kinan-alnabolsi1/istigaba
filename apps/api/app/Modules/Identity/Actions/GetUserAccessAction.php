<?php

namespace App\Modules\Identity\Actions;

use App\Modules\Identity\DTOs\UserAccessData;
use App\Modules\Identity\Queries\UserAccessQuery;
use Illuminate\Auth\AuthenticationException;

/**
 * Role, permission codes and activation of a user, for other modules that need an in-action check beyond
 * the route's `role:` / `permission:` middleware (e.g. listReportTypes `purpose=all`, D-25). Read fresh
 * from the database, like the middleware.
 */
final class GetUserAccessAction
{
    public function __construct(private readonly UserAccessQuery $access) {}

    /** @throws AuthenticationException when the user no longer exists or is inactive */
    public function handle(string $userId): UserAccessData
    {
        $access = $this->access->find($userId);
        if ($access === null || ! $access->isActive) {
            throw new AuthenticationException;
        }

        return $access;
    }
}
