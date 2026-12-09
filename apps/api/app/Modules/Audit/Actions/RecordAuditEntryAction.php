<?php

namespace App\Modules\Audit\Actions;

use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\DTOs\RecordedAuditEntryData;
use App\Modules\Audit\Models\AuditLog;
use App\Modules\Audit\Queries\ActorRoleQuery;
use Carbon\CarbonImmutable;
use LogicException;

/**
 * Appends one audit row (H4). Runs inside the caller's transaction when there is one, so a refused entry
 * rolls the audited change back too: an action that cannot be audited is not done.
 */
final class RecordAuditEntryAction
{
    public function __construct(private readonly ActorRoleQuery $roles) {}

    public function handle(AuditEntryData $entry): RecordedAuditEntryData
    {
        if ($entry->actorId !== null
            && ! $entry->action->allowsCitizenActor()
            && $this->roles->roleOf($entry->actorId) === ActorRoleQuery::CITIZEN) {
            throw new LogicException("A Citizen cannot be the actor of audit action {$entry->action->value} (S2 Q9, H1).");
        }

        $row = AuditLog::query()->create([
            'actor_id' => $entry->actorId,
            'action' => $entry->action->value,
            'entity_type' => $entry->entityType,
            'entity_id' => $entry->entityId,
            'old_value' => $entry->oldValue,
            'new_value' => $entry->newValue,
            'reason' => $entry->reason,
            'ip_address' => $entry->ipAddress,
        ]);

        return new RecordedAuditEntryData($row->id, CarbonImmutable::instance($row->created_at ?? now()));
    }
}
