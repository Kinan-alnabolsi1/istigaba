<?php

namespace App\Modules\Identity\DTOs;

use Carbon\CarbonImmutable;

/** Contract `UserAdmin` (FR-034): no password hash, tokens or precise location. */
final readonly class AdminUserData
{
    /** @param array{id: int, name: string, unit_type: string}|null $fieldUnit */
    public function __construct(
        public string $id,
        public int $roleId,
        public string $roleName,
        public ?array $fieldUnit,
        public string $fullName,
        public string $email,
        public ?string $phone,
        public bool $isActive,
        public bool $locationConsent,
        public CarbonImmutable $createdAt,
        public ?CarbonImmutable $updatedAt,
    ) {}
}
