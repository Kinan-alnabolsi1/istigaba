<?php

namespace App\Modules\Operations\Queries;

use App\Modules\AiDrafts\Actions\GetOperationsAiExtractionAction;
use App\Modules\Operations\DTOs\ActiveAssignmentRefData;
use App\Modules\Operations\DTOs\MapReportPointData;
use App\Modules\Operations\DTOs\OperationsReportData;
use App\Modules\Operations\DTOs\OperationsReporterData;
use App\Modules\Operations\DTOs\OperationsReportFilterData;
use App\Modules\Operations\DTOs\OperationsReportSummaryData;
use App\Modules\Operations\DTOs\OperationsTimelineEntryData;
use App\Modules\Operations\DTOs\StaffRefData;
use App\Modules\Reporting\DTOs\AttachmentData;
use App\Modules\Reporting\DTOs\ReportTypeData;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use stdClass;

/**
 * Dispatcher reads over reports (FR-019, FR-020, FR-022, FR-023). Read-only: no status, timeline or
 * audit writes. H1: reporter identity columns are joined only for non-anonymous rows, so an anonymous
 * report never carries a name or phone past this class.
 */
final class OperationsReportQuery
{
    public function __construct(private readonly GetOperationsAiExtractionAction $aiExtractions) {}

    private const STAFF_ROLES = ['Dispatcher', 'Field Unit Representative', 'System Administrator'];

    /** @return array{items: list<OperationsReportSummaryData>, total: int} */
    public function page(OperationsReportFilterData $filters): array
    {
        $query = $this->filtered($filters);
        $total = (clone $query)->count();
        $this->withReporter($query);
        $this->order($query, $filters->sort);
        $rows = $query->forPage($filters->page, $filters->perPage)->get();

        return ['items' => $rows->map(fn (stdClass $row): OperationsReportSummaryData => self::summary($row))->values()->all(), 'total' => $total];
    }

    /** @return list<MapReportPointData> */
    public function points(OperationsReportFilterData $filters): array
    {
        $query = $this->filtered($filters)->whereNotNull('r.location')
            ->select(['r.id', 'r.report_type_id', 't.category', 't.name', 't.responsible_authority', 'r.severity', 'r.current_status'])
            ->selectRaw('ST_Y(r.location::geometry) AS latitude, ST_X(r.location::geometry) AS longitude')
            ->orderByDesc('r.created_at')->orderBy('r.id');

        return $query->get()->map(fn (stdClass $row): MapReportPointData => new MapReportPointData(
            (string) $row->id,
            self::type($row),
            $row->severity === null ? null : (string) $row->severity,
            (string) $row->current_status,
            ['latitude' => (float) $row->latitude, 'longitude' => (float) $row->longitude],
        ))->values()->all();
    }

    public function find(string $reportId): ?OperationsReportData
    {
        if (! Str::isUuid($reportId)) {
            return null;
        }
        $query = DB::table('reports as r')->join('report_types as t', 't.id', '=', 'r.report_type_id')->where('r.id', $reportId);
        $this->withReporter($query);
        $row = $query->leftJoin('users as closer', 'closer.id', '=', 'r.closed_by')
            ->addSelect(['r.description', 'r.close_reason', 'r.closed_at', 'r.updated_at', 'closer.id as closer_id', 'closer.full_name as closer_name'])
            ->first();
        if ($row === null) {
            return null;
        }

        return new OperationsReportData(
            summary: self::summary($row),
            description: $row->description === null ? null : (string) $row->description,
            closeReason: $row->close_reason === null ? null : (string) $row->close_reason,
            closedBy: $row->closer_id === null ? null : new StaffRefData((string) $row->closer_id, (string) $row->closer_name),
            closedAt: self::time($row->closed_at),
            timeline: $this->timeline($reportId),
            attachments: $this->attachments($reportId),
            updatedAt: self::time($row->updated_at),
            activeAssignment: $this->activeAssignment($reportId),
            aiExtraction: $this->aiExtractions->handle($reportId),
        );
    }

    /** S7-D16: the report's non-cancelled assignment (the partial unique index allows at most one). */
    private function activeAssignment(string $reportId): ?ActiveAssignmentRefData
    {
        $row = DB::table('assignments as a')->join('field_units as u', 'u.id', '=', 'a.field_unit_id')
            ->where('a.report_id', $reportId)->where('a.mission_status', '<>', 'cancelled')
            ->first(['a.id', 'a.mission_status', 'u.id as unit_id', 'u.name as unit_name', 'u.unit_type']);

        return $row === null ? null : new ActiveAssignmentRefData((string) $row->id, (int) $row->unit_id, (string) $row->unit_name, (string) $row->unit_type, (string) $row->mission_status);
    }

    private function filtered(OperationsReportFilterData $f): Builder
    {
        $query = DB::table('reports as r')->join('report_types as t', 't.id', '=', 'r.report_type_id');
        if ($f->statuses !== null) {
            $query->whereIn('r.current_status', $f->statuses);
        }
        foreach (['r.report_type_id' => $f->reportTypeId, 't.category' => $f->category, 'r.severity' => $f->severity,
            'r.source' => $f->source, 'r.administrative_area' => $f->administrativeArea] as $column => $value) {
            if ($value !== null) {
                $query->where($column, $value);
            }
        }
        if ($f->createdFrom !== null) {
            $query->where('r.created_at', '>=', $f->createdFrom->utc()->format('Y-m-d H:i:s.uP'));
        }
        if ($f->createdTo !== null) {
            $query->where('r.created_at', '<=', $f->createdTo->utc()->format('Y-m-d H:i:s.uP'));
        }
        if ($f->bbox !== null) {
            $query->whereRaw('ST_Intersects(r.location::geometry, ST_MakeEnvelope(?, ?, ?, ?, 4326))', $f->bbox);
        }

        return $query;
    }

    private function withReporter(Builder $query): void
    {
        $query->leftJoin('users as reporter', function (JoinClause $join): void {
            $join->on('reporter.id', '=', 'r.reporter_id')->where('r.is_anonymous', '=', false);
        })->select([
            'r.id', 'r.source', 'r.report_type_id', 't.category', 't.name', 't.responsible_authority', 'r.is_anonymous',
            'reporter.full_name as reporter_name', 'reporter.phone as reporter_phone', 'r.severity', 'r.priority_score',
            'r.current_status', 'r.administrative_area', 'r.location_text', 'r.created_at',
        ])->selectRaw('ST_Y(r.location::geometry) AS latitude, ST_X(r.location::geometry) AS longitude');
    }

    /**
     * `priority` (FR-022, S3 Q3): open reports with a score first (score high to low, then oldest), then open
     * unclassified reports (oldest first), then closed reports (most recently closed first). The order is
     * advisory: every row stays selectable.
     */
    private function order(Builder $query, string $sort): void
    {
        if ($sort !== 'priority') {
            $direction = $sort === 'created_at' ? 'asc' : 'desc';
            $query->orderBy('r.created_at', $direction)->orderBy('r.id', $direction);

            return;
        }
        $query->orderByRaw("CASE WHEN r.current_status = 'closed' THEN 2 WHEN r.priority_score IS NULL THEN 1 ELSE 0 END")
            ->orderByRaw('r.priority_score DESC NULLS LAST')
            ->orderByRaw("CASE WHEN r.current_status = 'closed' THEN r.closed_at END DESC NULLS LAST")
            ->orderByRaw("CASE WHEN r.current_status <> 'closed' THEN r.created_at END ASC")
            ->orderByDesc('r.created_at')
            ->orderBy('r.id');
    }

    /** @return list<OperationsTimelineEntryData> */
    private function timeline(string $reportId): array
    {
        return DB::table('report_timeline as tl')
            ->leftJoin('users as actor', 'actor.id', '=', 'tl.changed_by')
            ->leftJoin('roles as role', 'role.id', '=', 'actor.role_id')
            ->where('tl.report_id', $reportId)
            ->orderBy('tl.changed_at')->orderBy('tl.id')
            ->get(['tl.status', 'tl.changed_at', 'tl.note', 'actor.id as actor_id', 'actor.full_name as actor_name', 'role.name as role_name'])
            ->map(function (stdClass $row): OperationsTimelineEntryData {
                // Staff only. A system row, or any non-staff actor, never exposes a person.
                $staff = $row->actor_id !== null && in_array($row->role_name, self::STAFF_ROLES, true);

                return new OperationsTimelineEntryData(
                    (string) $row->status,
                    CarbonImmutable::parse((string) $row->changed_at),
                    $staff ? (string) $row->role_name : 'system',
                    $staff ? new StaffRefData((string) $row->actor_id, (string) $row->actor_name) : null,
                    $row->note === null ? null : (string) $row->note,
                );
            })->values()->all();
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

    private static function summary(stdClass $row): OperationsReportSummaryData
    {
        $anonymous = (bool) $row->is_anonymous;

        return new OperationsReportSummaryData(
            id: (string) $row->id,
            source: (string) $row->source,
            type: self::type($row),
            reporter: new OperationsReporterData(
                $anonymous,
                $anonymous ? null : (string) $row->reporter_name,
                $anonymous || $row->reporter_phone === null ? null : (string) $row->reporter_phone,
            ),
            severity: $row->severity === null ? null : (string) $row->severity,
            priorityScore: $row->priority_score === null ? null : (float) $row->priority_score,
            status: (string) $row->current_status,
            administrativeArea: $row->administrative_area === null ? null : (string) $row->administrative_area,
            location: $row->latitude === null ? null : ['latitude' => (float) $row->latitude, 'longitude' => (float) $row->longitude],
            locationText: $row->location_text === null ? null : (string) $row->location_text,
            createdAt: CarbonImmutable::parse((string) $row->created_at),
        );
    }

    private static function type(stdClass $row): ReportTypeData
    {
        return new ReportTypeData((int) $row->report_type_id, (string) $row->category, (string) $row->name, (string) $row->responsible_authority);
    }

    private static function time(mixed $value): ?CarbonImmutable
    {
        return $value === null ? null : CarbonImmutable::parse((string) $value);
    }
}
