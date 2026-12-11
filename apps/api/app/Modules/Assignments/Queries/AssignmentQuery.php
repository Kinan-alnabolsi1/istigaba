<?php

namespace App\Modules\Assignments\Queries;

use App\Modules\Assignments\DTOs\AssignmentData;
use App\Modules\Assignments\DTOs\FieldAssignmentData;
use App\Modules\Assignments\DTOs\FieldAssignmentFilterData;
use App\Modules\Assignments\DTOs\FieldReporterData;
use App\Modules\Assignments\DTOs\UnitRefData;
use App\Modules\Operations\DTOs\StaffRefData;
use App\Modules\Reporting\DTOs\AttachmentData;
use App\Modules\Reporting\DTOs\ReportTypeData;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use stdClass;

/**
 * Assignment reads (FR-026 operations, FR-031 field). H1/D-19: the reporter's name is joined only for
 * identified reports and only in the field detail; ids, phone, email and the reporter's location never are.
 */
final class AssignmentQuery
{
    /** Severity rank for the field Active list (S7-G3): critical first, unclassified last. */
    private const SEVERITY_RANK = "CASE r.severity WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 WHEN 'low' THEN 1 ELSE 0 END";

    private const ACTIVE_STATUSES = ['assigned', 'en_route', 'on_site'];

    private const HISTORY_STATUSES = ['mission_completed', 'cancelled'];

    public function reportExists(string $reportId): bool
    {
        return Str::isUuid($reportId) && DB::table('reports')->where('id', $reportId)->exists();
    }

    public function operations(string $assignmentId): ?AssignmentData
    {
        $row = $this->operationsBase()->where('a.id', $assignmentId)->first();

        return $row === null ? null : self::toAssignment($row);
    }

    /** @return list<AssignmentData> newest first, cancelled ones included */
    public function history(string $reportId): array
    {
        return $this->operationsBase()->where('a.report_id', $reportId)
            ->orderByDesc('a.assigned_at')->orderByDesc('a.id')->get()
            ->map(fn (stdClass $row): AssignmentData => self::toAssignment($row))->values()->all();
    }

    public function active(string $reportId): ?AssignmentData
    {
        $row = $this->operationsBase()->where('a.report_id', $reportId)->where('a.mission_status', '<>', 'cancelled')->first();

        return $row === null ? null : self::toAssignment($row);
    }

    /** @return array{items: list<FieldAssignmentData>, total: int} */
    public function fieldPage(int $fieldUnitId, FieldAssignmentFilterData $f): array
    {
        $query = $this->fieldBase()->where('a.field_unit_id', $fieldUnitId)
            ->when($f->missionStatus !== null, fn (Builder $q) => $q->where('a.mission_status', $f->missionStatus))
            ->when($f->active === true, fn (Builder $q) => $q->whereIn('a.mission_status', self::ACTIVE_STATUSES))
            ->when($f->active === false, fn (Builder $q) => $q->whereIn('a.mission_status', self::HISTORY_STATUSES))
            ->when($f->reportId !== null, fn (Builder $q) => $q->where('a.report_id', $f->reportId));
        $total = (clone $query)->count();
        if ($f->active === true) {
            $query->orderByRaw(self::SEVERITY_RANK.' DESC')->orderBy('a.assigned_at')->orderBy('a.id');
        } else {
            $query->orderByDesc('a.assigned_at')->orderByDesc('a.id');
        }
        $rows = $query->forPage($f->page, $f->perPage)->get();

        return ['items' => $rows->map(fn (stdClass $row): FieldAssignmentData => self::toField($row))->values()->all(), 'total' => $total];
    }

    /** One assignment of the unit as the field sees it; null for any other unit (404). */
    public function fieldSummary(string $assignmentId, int $fieldUnitId): ?FieldAssignmentData
    {
        if (! Str::isUuid($assignmentId)) {
            return null;
        }
        $row = $this->fieldBase()->where('a.id', $assignmentId)->where('a.field_unit_id', $fieldUnitId)->first();

        return $row === null ? null : self::toField($row);
    }

    /** Detail with description, the D-19 reporter projection and the report's attachments. */
    public function fieldDetail(string $assignmentId, int $fieldUnitId): ?FieldAssignmentData
    {
        if (! Str::isUuid($assignmentId)) {
            return null;
        }
        $row = $this->fieldBase()
            ->leftJoin('users as reporter', function ($join): void {
                // Identified reports only: an anonymous report never joins the reporter row (H1).
                $join->on('reporter.id', '=', 'r.reporter_id')->where('r.is_anonymous', '=', false);
            })
            ->addSelect(['r.description', 'r.is_anonymous', 'reporter.full_name as reporter_name'])
            ->where('a.id', $assignmentId)->where('a.field_unit_id', $fieldUnitId)->first();
        if ($row === null) {
            return null;
        }
        $base = self::toField($row);
        $anonymous = (bool) $row->is_anonymous;

        return new FieldAssignmentData(
            $base->id, $base->reportId, $base->missionStatus, $base->assignedAt, $base->enRouteAt, $base->onSiteAt,
            $base->completedAt, $base->cancelledAt, $base->reportType, $base->severity, $base->reportStatus,
            $base->locationText, $base->location,
            description: $row->description === null ? null : (string) $row->description,
            reporter: new FieldReporterData($anonymous, $anonymous ? FieldReporterData::ANONYMOUS_LABEL : (string) $row->reporter_name),
            attachments: $this->attachments($base->reportId),
        );
    }

    /** @return list<AttachmentData> */
    private function attachments(string $reportId): array
    {
        return DB::table('report_attachments')->where('report_id', $reportId)->orderBy('uploaded_at')->orderBy('id')
            ->get(['id', 'report_id', 'file_type', 'mime_type', 'size_bytes', 'uploaded_at'])
            ->map(fn (stdClass $a): AttachmentData => new AttachmentData(
                (string) $a->id, (string) $a->report_id, (string) $a->file_type,
                $a->mime_type === null ? null : (string) $a->mime_type,
                $a->size_bytes === null ? null : (int) $a->size_bytes,
                CarbonImmutable::parse((string) $a->uploaded_at),
            ))->values()->all();
    }

    private function operationsBase(): Builder
    {
        return DB::table('assignments as a')
            ->join('field_units as u', 'u.id', '=', 'a.field_unit_id')
            ->join('users as by', 'by.id', '=', 'a.assigned_by')
            ->select([
                'a.id', 'a.report_id', 'a.mission_status', 'a.assigned_at', 'a.en_route_at', 'a.on_site_at', 'a.completed_at', 'a.cancelled_at',
                'u.id as unit_id', 'u.name as unit_name', 'u.unit_type', 'by.id as by_id', 'by.full_name as by_name',
            ]);
    }

    private function fieldBase(): Builder
    {
        return DB::table('assignments as a')
            ->join('reports as r', 'r.id', '=', 'a.report_id')
            ->join('report_types as t', 't.id', '=', 'r.report_type_id')
            ->select([
                'a.id', 'a.report_id', 'a.mission_status', 'a.assigned_at', 'a.en_route_at', 'a.on_site_at', 'a.completed_at', 'a.cancelled_at',
                'r.severity', 'r.current_status', 'r.location_text', 'r.report_type_id', 't.category', 't.name as type_name', 't.responsible_authority',
            ])
            ->selectRaw('ST_Y(r.location::geometry) AS latitude, ST_X(r.location::geometry) AS longitude');
    }

    private static function toAssignment(stdClass $row): AssignmentData
    {
        return new AssignmentData(
            id: (string) $row->id,
            reportId: (string) $row->report_id,
            fieldUnit: new UnitRefData((int) $row->unit_id, (string) $row->unit_name, (string) $row->unit_type),
            assignedBy: new StaffRefData((string) $row->by_id, (string) $row->by_name),
            missionStatus: (string) $row->mission_status,
            assignedAt: CarbonImmutable::parse((string) $row->assigned_at),
            enRouteAt: self::time($row->en_route_at),
            onSiteAt: self::time($row->on_site_at),
            completedAt: self::time($row->completed_at),
            cancelledAt: self::time($row->cancelled_at),
        );
    }

    private static function toField(stdClass $row): FieldAssignmentData
    {
        return new FieldAssignmentData(
            id: (string) $row->id,
            reportId: (string) $row->report_id,
            missionStatus: (string) $row->mission_status,
            assignedAt: CarbonImmutable::parse((string) $row->assigned_at),
            enRouteAt: self::time($row->en_route_at),
            onSiteAt: self::time($row->on_site_at),
            completedAt: self::time($row->completed_at),
            cancelledAt: self::time($row->cancelled_at),
            reportType: new ReportTypeData((int) $row->report_type_id, (string) $row->category, (string) $row->type_name, (string) $row->responsible_authority),
            severity: $row->severity === null ? null : (string) $row->severity,
            reportStatus: (string) $row->current_status,
            locationText: $row->location_text === null ? null : (string) $row->location_text,
            location: $row->latitude === null ? null : ['latitude' => (float) $row->latitude, 'longitude' => (float) $row->longitude],
        );
    }

    private static function time(mixed $value): ?CarbonImmutable
    {
        return $value === null ? null : CarbonImmutable::parse((string) $value);
    }
}
