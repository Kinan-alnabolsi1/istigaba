<?php

namespace App\Modules\Reporting\Http\Resources;

use App\Modules\Reporting\DTOs\RevealedIdentityData;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Contract `RevealedIdentity` (FR-037). The ONLY resource that outputs an anonymous reporter's identity; it is
 * returned only by the audited reveal route, which sends `Cache-Control: no-store` (H1).
 *
 * @property RevealedIdentityData $resource
 */
final class AdminRevealedIdentityResource extends JsonResource
{
    public function __construct(RevealedIdentityData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'report_id' => $this->resource->reportId,
            'reporter' => [
                'id' => $this->resource->reporterId,
                'full_name' => $this->resource->fullName,
                'email' => $this->resource->email,
                'phone' => $this->resource->phone,
            ],
            'revealed_at' => $this->resource->revealedAt->toIso8601String(),
            'audit_log_id' => $this->resource->auditLogId,
        ];
    }
}
