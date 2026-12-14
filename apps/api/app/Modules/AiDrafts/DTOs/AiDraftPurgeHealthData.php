<?php

namespace App\Modules\AiDrafts\DTOs;

/** R-MON result: OK, WARNING, CRITICAL or BREACH, with the two measured ages (seconds) and the backlog size. */
final readonly class AiDraftPurgeHealthData
{
    public function __construct(
        public string $status,
        public float $oldestEligibleAgeSeconds,
        public ?float $heartbeatAgeSeconds,
        public int $eligibleCount,
    ) {}
}
