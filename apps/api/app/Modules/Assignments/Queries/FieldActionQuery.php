<?php

namespace App\Modules\Assignments\Queries;

use App\Modules\Assignments\DTOs\FieldActionData;
use App\Modules\Operations\DTOs\StaffRefData;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use stdClass;

/** Field action reports (FR-033). `attachment_url` is a private-disk path and never leaves this module. */
final class FieldActionQuery
{
    public function insert(string $id, string $assignmentId, string $submittedBy, string $actionTaken, ?string $attachmentPath, CarbonImmutable $at): void
    {
        DB::table('field_actions')->insert([
            'id' => $id, 'assignment_id' => $assignmentId, 'submitted_by' => $submittedBy,
            'action_taken' => $actionTaken, 'attachment_url' => $attachmentPath, 'submitted_at' => $at,
        ]);
    }

    public function find(string $id): ?FieldActionData
    {
        $row = $this->base()->where('f.id', $id)->first();

        return $row === null ? null : self::toData($row);
    }

    /** @return list<FieldActionData> newest first */
    public function forAssignment(string $assignmentId): array
    {
        return $this->list($this->base()->where('f.assignment_id', $assignmentId));
    }

    /** @return list<FieldActionData> across every assignment of the report, newest first */
    public function forReport(string $reportId): array
    {
        return $this->list($this->base()->where('a.report_id', $reportId));
    }

    /** Stored path of an action's attachment, scoped to an assignment or to a report; null when none. */
    public function attachmentPath(string $fieldActionId, ?string $assignmentId, ?string $reportId): ?string
    {
        if (! Str::isUuid($fieldActionId)) {
            return null;
        }
        $path = DB::table('field_actions as f')->join('assignments as a', 'a.id', '=', 'f.assignment_id')
            ->where('f.id', $fieldActionId)
            ->when($assignmentId !== null, fn (Builder $q) => $q->where('f.assignment_id', $assignmentId))
            ->when($reportId !== null, fn (Builder $q) => $q->where('a.report_id', $reportId))
            ->value('f.attachment_url');

        return $path === null ? null : (string) $path;
    }

    /** @return list<FieldActionData> */
    private function list(Builder $query): array
    {
        return $query->orderByDesc('f.submitted_at')->orderByDesc('f.id')->get()
            ->map(fn (stdClass $row): FieldActionData => self::toData($row))->values()->all();
    }

    private function base(): Builder
    {
        return DB::table('field_actions as f')
            ->join('assignments as a', 'a.id', '=', 'f.assignment_id')
            ->join('users as by', 'by.id', '=', 'f.submitted_by')
            ->select(['f.id', 'f.assignment_id', 'a.report_id', 'f.action_taken', 'f.attachment_url', 'f.submitted_at', 'by.id as by_id', 'by.full_name as by_name']);
    }

    private static function toData(stdClass $row): FieldActionData
    {
        return new FieldActionData(
            id: (string) $row->id,
            assignmentId: (string) $row->assignment_id,
            reportId: (string) $row->report_id,
            submittedBy: new StaffRefData((string) $row->by_id, (string) $row->by_name),
            actionTaken: (string) $row->action_taken,
            hasAttachment: $row->attachment_url !== null,
            submittedAt: CarbonImmutable::parse((string) $row->submitted_at),
        );
    }
}
