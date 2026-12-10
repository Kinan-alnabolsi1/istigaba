<?php

namespace App\Modules\Operations\Queries;

use App\Modules\Operations\DTOs\LockedReportData;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Writes of the dispatcher workflow (FR-023, FR-024, FR-028). Callers run inside a transaction: `lock()`
 * takes `SELECT … FOR UPDATE` on the report row so two concurrent transitions serialise and the second sees
 * the new status (STATE_TRANSITIONS §1.2). Only the transition Actions use this class.
 */
final class ReportWorkflowQuery
{
    public function lock(string $reportId): ?LockedReportData
    {
        if (! Str::isUuid($reportId)) {
            return null;
        }
        $row = DB::table('reports as r')->join('report_types as t', 't.id', '=', 'r.report_type_id')
            ->where('r.id', $reportId)
            // Lock the report row only, not the joined report type (other reports of that type stay free).
            ->lock('for update of r')
            ->select(['r.id', 'r.reporter_id', 'r.report_type_id', 't.name as type_name', 'r.current_status', 'r.severity', 'r.priority_score', 'r.description', 'r.location_text', 'r.administrative_area'])
            ->selectRaw('ST_Y(r.location::geometry) AS latitude, ST_X(r.location::geometry) AS longitude')
            ->first();
        if ($row === null) {
            return null;
        }

        return new LockedReportData(
            id: (string) $row->id,
            reporterId: (string) $row->reporter_id,
            reportTypeId: (int) $row->report_type_id,
            reportTypeName: (string) $row->type_name,
            status: (string) $row->current_status,
            severity: $row->severity === null ? null : (string) $row->severity,
            priorityScore: $row->priority_score === null ? null : number_format((float) $row->priority_score, 2, '.', ''),
            description: $row->description === null ? null : (string) $row->description,
            location: $row->latitude === null ? null : ['latitude' => (float) $row->latitude, 'longitude' => (float) $row->longitude],
            locationText: $row->location_text === null ? null : (string) $row->location_text,
            administrativeArea: $row->administrative_area === null ? null : (string) $row->administrative_area,
        );
    }

    public function changeStatus(string $reportId, string $status, string $actorId, CarbonImmutable $at): void
    {
        DB::table('reports')->where('id', $reportId)->update(['current_status' => $status, 'updated_at' => $at]);
        DB::table('report_timeline')->insert(['report_id' => $reportId, 'status' => $status, 'changed_by' => $actorId, 'changed_at' => $at, 'note' => null]);
    }

    public function close(string $reportId, string $reason, string $actorId, CarbonImmutable $at): void
    {
        DB::table('reports')->where('id', $reportId)->update([
            'current_status' => 'closed', 'close_reason' => $reason, 'closed_by' => $actorId, 'closed_at' => $at, 'updated_at' => $at,
        ]);
        DB::table('report_timeline')->insert(['report_id' => $reportId, 'status' => 'closed', 'changed_by' => $actorId, 'changed_at' => $at, 'note' => null]);
    }

    /**
     * Writes operational fields. `location` is a {latitude, longitude} pair; other values are scalars or null.
     *
     * @param  array<string, mixed>  $changes  column => new value (report_type_id, severity, priority_score, description, location, location_text, administrative_area)
     */
    public function updateFields(string $reportId, array $changes, CarbonImmutable $at): void
    {
        $location = $changes['location'] ?? null;
        unset($changes['location']);
        DB::table('reports')->where('id', $reportId)->update($changes + ['updated_at' => $at]);
        if (is_array($location)) {
            DB::update(
                'UPDATE reports SET location = ST_SetSRID(ST_MakePoint(?, ?), 4326)::geography WHERE id = ?',
                [$location['longitude'], $location['latitude'], $reportId],
            );
        }
    }
}
