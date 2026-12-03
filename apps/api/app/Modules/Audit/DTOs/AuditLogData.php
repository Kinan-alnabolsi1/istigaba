<?php

namespace App\Modules\Audit\DTOs;

use Carbon\CarbonImmutable;

/** Contract `AuditLog` (FR-035). `actor` is the acting user's id and name, or null (StaffRef, S2 Q9). */
final readonly class AuditLogData
{
    /**
     * @param  array{id: string, full_name: string}|null  $actor
     * @param  array<string, mixed>|null  $oldValue
     * @param  array<string, mixed>|null  $newValue
     */
    public function __construct(
        public int $id,
        public ?array $actor,
        public string $action,
        public string $entityType,
        public ?string $entityId,
        public ?array $oldValue,
        public ?array $newValue,
        public ?string $reason,
        public ?string $ipAddress,
        public CarbonImmutable $createdAt,
    ) {}
}
