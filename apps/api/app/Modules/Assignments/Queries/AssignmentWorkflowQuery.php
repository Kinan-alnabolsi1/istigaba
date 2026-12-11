<?php

namespace App\Modules\Assignments\Queries;

use App\Modules\Assignments\DTOs\AssignmentReportData;
use App\Modules\Assignments\DTOs\LockedAssignmentData;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use stdClass;

/**
 * Writes of the assignment and mission lifecycles (STATE_TRANSITIONS §2). Callers run inside a transaction and
 * always lock the report row first, then the assignment row (S7-D2), so assignment, reassignment, early closure
 * and mission transitions serialise without deadlocks. Only the transition Actions use this class.
 */
final class AssignmentWorkflowQuery
{
    /** Constraint of the partial unique index (migration 2026_11_26_000009). */
    public const ACTIVE_INDEX = 'assignments_one_active_per_report';

    private const COLUMNS = ['id', 'report_id', 'field_unit_id', 'mission_status'];

    public function lockReport(string $reportId): ?AssignmentReportData
    {
        if (! Str::isUuid($reportId)) {
            return null;
        }
        $row = DB::table('reports')->where('id', $reportId)->lockForUpdate()
            ->select(['id', 'reporter_id', 'current_status', 'severity'])
            ->selectRaw('ST_Y(location::geometry) AS latitude, ST_X(location::geometry) AS longitude')
            ->first();

        return $row === null ? null : new AssignmentReportData(
            id: (string) $row->id,
            reporterId: (string) $row->reporter_id,
            status: (string) $row->current_status,
            severity: $row->severity === null ? null : (string) $row->severity,
            location: $row->latitude === null ? null : ['latitude' => (float) $row->latitude, 'longitude' => (float) $row->longitude],
        );
    }

    /** The report's non-cancelled assignment, locked. */
    public function lockActive(string $reportId): ?LockedAssignmentData
    {
        $row = DB::table('assignments')->where('report_id', $reportId)->where('mission_status', '<>', 'cancelled')
            ->lockForUpdate()->first(self::COLUMNS);

        return $row === null ? null : self::toLocked($row);
    }

    /** Unlocked read, to learn which report row to lock first. */
    public function find(string $assignmentId): ?LockedAssignmentData
    {
        if (! Str::isUuid($assignmentId)) {
            return null;
        }
        $row = DB::table('assignments')->where('id', $assignmentId)->first(self::COLUMNS);

        return $row === null ? null : self::toLocked($row);
    }

    public function lock(string $assignmentId): ?LockedAssignmentData
    {
        $row = DB::table('assignments')->where('id', $assignmentId)->lockForUpdate()->first(self::COLUMNS);

        return $row === null ? null : self::toLocked($row);
    }

    public function unitExists(int $fieldUnitId): bool
    {
        return DB::table('field_units')->where('id', $fieldUnitId)->exists();
    }

    /** New `assigned` row. A second active row for the report raises a unique violation on ACTIVE_INDEX. */
    public function insert(string $reportId, int $fieldUnitId, string $assignedBy, CarbonImmutable $at): string
    {
        $id = (string) Str::uuid();
        DB::table('assignments')->insert([
            'id' => $id, 'report_id' => $reportId, 'field_unit_id' => $fieldUnitId, 'assigned_by' => $assignedBy,
            'mission_status' => 'assigned', 'assigned_at' => $at,
        ]);

        return $id;
    }

    public function cancel(string $assignmentId, CarbonImmutable $at): void
    {
        DB::table('assignments')->where('id', $assignmentId)->update(['mission_status' => 'cancelled', 'cancelled_at' => $at]);
    }

    /** Mission step with its stage timestamp column (`en_route_at`, `on_site_at`, `completed_at`). */
    public function advance(string $assignmentId, string $status, string $stageColumn, CarbonImmutable $at): void
    {
        DB::table('assignments')->where('id', $assignmentId)->update(['mission_status' => $status, $stageColumn => $at]);
    }

    /** Report status and its timeline row, in the caller's transaction. */
    public function changeReportStatus(string $reportId, string $status, string $actorId, ?string $note, CarbonImmutable $at): void
    {
        DB::table('reports')->where('id', $reportId)->update(['current_status' => $status, 'updated_at' => $at]);
        DB::table('report_timeline')->insert(['report_id' => $reportId, 'status' => $status, 'changed_by' => $actorId, 'changed_at' => $at, 'note' => $note]);
    }

    private static function toLocked(stdClass $row): LockedAssignmentData
    {
        return new LockedAssignmentData((string) $row->id, (string) $row->report_id, (int) $row->field_unit_id, (string) $row->mission_status);
    }
}
