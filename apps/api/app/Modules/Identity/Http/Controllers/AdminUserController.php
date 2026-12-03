<?php

namespace App\Modules\Identity\Http\Controllers;

use App\Modules\Identity\Actions\CreateUserAction;
use App\Modules\Identity\Actions\DeactivateUserAction;
use App\Modules\Identity\Actions\GetUserAction;
use App\Modules\Identity\Actions\ListUsersAction;
use App\Modules\Identity\Actions\ReactivateUserAction;
use App\Modules\Identity\Actions\UpdateUserAction;
use App\Modules\Identity\DTOs\AdminUserData;
use App\Modules\Identity\Http\Requests\CreateUserRequest;
use App\Modules\Identity\Http\Requests\ListUsersRequest;
use App\Modules\Identity\Http\Requests\UpdateUserRequest;
use App\Modules\Identity\Http\Resources\AdminUserResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** User Management tag (FR-034), System Administrator with `user.manage`. */
final class AdminUserController
{
    use ResolvesCaller;

    public function index(ListUsersRequest $request, ListUsersAction $action): JsonResponse
    {
        $page = $action->handle($request->filter());

        return new JsonResponse([
            'data' => array_map(
                fn (AdminUserData $user): array => (new AdminUserResource($user))->resolve($request),
                $page->items(),
            ),
            'meta' => ['page' => $page->currentPage(), 'per_page' => $page->perPage(), 'total' => $page->total()],
        ]);
    }

    public function show(Request $request, string $userId, GetUserAction $action): AdminUserResource
    {
        return new AdminUserResource($action->handle($userId));
    }

    public function store(CreateUserRequest $request, CreateUserAction $action): JsonResponse
    {
        $user = $action->handle($request->toData(), $this->callerId($request), $this->context($request));

        return (new AdminUserResource($user))->response($request)->setStatusCode(201);
    }

    public function update(UpdateUserRequest $request, string $userId, UpdateUserAction $action): AdminUserResource
    {
        return new AdminUserResource($action->handle($userId, $request->toData(), $this->callerId($request), $this->context($request)));
    }

    public function deactivate(Request $request, string $userId, DeactivateUserAction $action): AdminUserResource
    {
        return new AdminUserResource($action->handle($userId, $this->callerId($request), $this->context($request)));
    }

    public function reactivate(Request $request, string $userId, ReactivateUserAction $action): AdminUserResource
    {
        return new AdminUserResource($action->handle($userId, $this->callerId($request), $this->context($request)));
    }
}
