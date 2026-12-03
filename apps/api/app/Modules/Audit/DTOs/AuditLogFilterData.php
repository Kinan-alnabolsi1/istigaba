<?php

namespace App\Modules\Audit\DTOs;

use Carbon\CarbonImmutable;

/** listAuditLogs query (FR-035): optional filters, inclusive UTC bounds, page / per_page (D-27). */
final readonly class AuditLogFilterData
{
    public function __construct(
        public ?string $actorId = null,
        public ?string $action = null,
        public ?string $entityType = null,
        public ?string $entityId = null,
        public ?CarbonImmutable $from = null,
        public ?CarbonImmutable $to = null,
        public int $page = 1,
        public int $perPage = 25,
    ) {}
}
