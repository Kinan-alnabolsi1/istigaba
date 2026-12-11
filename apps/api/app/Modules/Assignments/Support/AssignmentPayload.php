<?php

namespace App\Modules\Assignments\Support;

use App\Modules\Assignments\DTOs\AssignmentData;
use App\Modules\Assignments\DTOs\FieldAssignmentData;
use App\Modules\Assignments\DTOs\FieldUnitData;
use Carbon\CarbonImmutable;

/**
 * The one place that turns assignment DTOs into contract shapes, so REST Resources and WebSocket events
 * can never drift apart (dual-surface rule, CLAUDE.md §3.7). Identity-free by construction (H1).
 */
final class AssignmentPayload
{
    /** @return array<string, mixed> contract `Assignment` */
    public static function operations(AssignmentData $a): array
    {
        return [
            'id' => $a->id,
            'report_id' => $a->reportId,
            'field_unit' => ['id' => $a->fieldUnit->id, 'name' => $a->fieldUnit->name, 'unit_type' => $a->fieldUnit->unitType],
            'assigned_by' => ['id' => $a->assignedBy->id, 'full_name' => $a->assignedBy->fullName],
            'mission_status' => $a->missionStatus,
            'is_active' => $a->isActive(),
            'assigned_at' => self::time($a->assignedAt),
            'en_route_at' => self::time($a->enRouteAt),
            'on_site_at' => self::time($a->onSiteAt),
            'completed_at' => self::time($a->completedAt),
            'cancelled_at' => self::time($a->cancelledAt),
        ];
    }

    /**
     * The operations event form of `Assignment` (S7-D18): REALTIME_EVENTS §2 rule 2 (no person's name or user id in
     * any event) wins over §3.3, so `assigned_by` is left out, as S6-D4 did for the reporter. Clients read it over REST.
     *
     * @return array<string, mixed>
     */
    public static function operationsEvent(AssignmentData $a): array
    {
        $payload = self::operations($a);
        unset($payload['assigned_by']);

        return $payload;
    }

    /** @return array<string, mixed> contract `FieldAssignmentSummary` */
    public static function fieldSummary(FieldAssignmentData $a): array
    {
        return [
            'id' => $a->id,
            'report_id' => $a->reportId,
            'mission_status' => $a->missionStatus,
            'assigned_at' => self::time($a->assignedAt),
            'completed_at' => self::time($a->completedAt),
            'cancelled_at' => self::time($a->cancelledAt),
            'report' => [
                'report_type' => ['id' => $a->reportType->id, 'category' => $a->reportType->category, 'name' => $a->reportType->name],
                'severity' => $a->severity,
                'status' => $a->reportStatus,
                'location_text' => $a->locationText,
                'location' => $a->location,
            ],
        ];
    }

    /** @return array<string, mixed> contract `FieldUnit` */
    public static function unit(FieldUnitData $u): array
    {
        return [
            'id' => $u->id,
            'name' => $u->name,
            'unit_type' => $u->unitType,
            'availability' => $u->availability,
            'location' => $u->location,
            'location_updated_at' => self::time($u->locationUpdatedAt),
        ];
    }

    public static function time(?CarbonImmutable $at): ?string
    {
        return $at?->utc()->format('Y-m-d\TH:i:s\Z');
    }
}
