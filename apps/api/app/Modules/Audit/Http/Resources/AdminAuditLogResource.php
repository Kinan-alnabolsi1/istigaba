<?php

namespace App\Modules\Audit\Http\Resources;

use App\Modules\Audit\DTOs\AuditLogData;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use stdClass;

/**
 * Contract `AuditLog` (FR-035), System Administrator with `audit.view` only. Rows never hold passwords,
 * tokens, email or phone values (H6, tests/Privacy/AdminAuditPayloadTest.php) or a revealed identity.
 *
 * @property AuditLogData $resource
 */
final class AdminAuditLogResource extends JsonResource
{
    public function __construct(AuditLogData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $log = $this->resource;

        return [
            'id' => $log->id,
            'actor' => $log->actor,
            'action' => $log->action,
            'entity_type' => $log->entityType,
            'entity_id' => $log->entityId,
            'old_value' => self::object($log->oldValue),
            'new_value' => self::object($log->newValue),
            'reason' => $log->reason,
            'ip_address' => $log->ipAddress,
            'created_at' => $log->createdAt->utc()->format('Y-m-d\TH:i:s\Z'),
        ];
    }

    /**
     * The contract types the values as objects; an empty one must stay `{}`, not `[]`.
     *
     * @param  array<string, mixed>|null  $value
     * @return array<string, mixed>|stdClass|null
     */
    private static function object(?array $value): array|stdClass|null
    {
        return $value === [] ? new stdClass : $value;
    }
}
