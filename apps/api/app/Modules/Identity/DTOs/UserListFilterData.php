<?php

namespace App\Modules\Identity\DTOs;

/** listUsers query (FR-034): optional filters plus `page` / `per_page` (D-27: default 25, max 100). */
final readonly class UserListFilterData
{
    public function __construct(
        public ?int $roleId = null,
        public ?bool $isActive = null,
        public ?string $search = null,
        public int $page = 1,
        public int $perPage = 25,
    ) {}
}
