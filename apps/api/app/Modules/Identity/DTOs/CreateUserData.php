<?php

namespace App\Modules\Identity\DTOs;

/** createUser body (FR-034). `password` is the initial credential set by the administrator (D-07). */
final readonly class CreateUserData
{
    public function __construct(
        public int $roleId,
        public ?int $fieldUnitId,
        public string $fullName,
        public string $email,
        public ?string $phone,
        public string $password,
    ) {}
}
