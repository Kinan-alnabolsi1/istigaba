<?php

namespace App\Modules\Integration\DTOs;

use Carbon\CarbonImmutable;

/** Contract `SimulatedIntegrationLog` (FR-039). The payloads carry no reporter field (S7-D12). */
final readonly class SimulatedIntegrationLogData
{
    /**
     * @param  array<string, mixed>|null  $requestPayload
     * @param  array<string, mixed>|null  $responsePayload
     */
    public function __construct(
        public int $id,
        public string $assignmentId,
        public string $authority,
        public ?array $requestPayload,
        public ?array $responsePayload,
        public CarbonImmutable $createdAt,
    ) {}
}
