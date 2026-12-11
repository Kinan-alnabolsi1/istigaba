<?php

namespace App\Modules\Integration\Http\Resources;

use App\Modules\Integration\DTOs\SimulatedIntegrationLogData;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Contract `SimulatedIntegrationLog` (FR-039), admin audience. Payloads are the stored identity-free projection.
 *
 * @property SimulatedIntegrationLogData $resource
 */
final class AdminSimulatedIntegrationLogResource extends JsonResource
{
    public function __construct(SimulatedIntegrationLogData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->resource->id,
            'assignment_id' => $this->resource->assignmentId,
            'authority' => $this->resource->authority,
            'request_payload' => $this->resource->requestPayload,
            'response_payload' => $this->resource->responsePayload,
            'created_at' => $this->resource->createdAt->utc()->format('Y-m-d\TH:i:s\Z'),
        ];
    }
}
