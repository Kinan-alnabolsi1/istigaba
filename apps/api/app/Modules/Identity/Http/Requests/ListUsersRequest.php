<?php

namespace App\Modules\Identity\Http\Requests;

use App\Modules\Identity\DTOs\UserListFilterData;
use App\Support\Http\FailsAsMalformedQuery;
use Illuminate\Foundation\Http\FormRequest;

/** listUsers query (FR-034). A value that breaks its rule is 400 `malformed_request` (no 422 in this operation). */
final class ListUsersRequest extends FormRequest
{
    use FailsAsMalformedQuery;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'role_id' => ['sometimes', 'integer'],
            'is_active' => ['sometimes', 'in:true,false,1,0'],
            'search' => ['sometimes', 'nullable', 'string', 'max:255'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }

    public function filter(): UserListFilterData
    {
        $active = $this->query('is_active');

        return new UserListFilterData(
            roleId: $this->has('role_id') ? $this->integer('role_id') : null,
            isActive: $active === null ? null : in_array($active, ['true', '1'], true),
            search: $this->filled('search') ? (string) $this->string('search') : null,
            page: $this->integer('page', 1),
            perPage: $this->integer('per_page', 25),
        );
    }
}
