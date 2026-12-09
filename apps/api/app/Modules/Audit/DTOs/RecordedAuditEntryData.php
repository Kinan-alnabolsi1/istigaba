<?php

namespace App\Modules\Audit\DTOs;

use Carbon\CarbonImmutable;

/** The id and time of an audit row just written (the reveal returns both, FR-037). */
final readonly class RecordedAuditEntryData
{
    public function __construct(
        public int $id,
        public CarbonImmutable $createdAt,
    ) {}
}
