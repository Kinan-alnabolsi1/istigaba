<?php

namespace App\Modules\Reporting\Queries;

use App\Modules\Reporting\DTOs\AttachmentData;
use App\Modules\Reporting\DTOs\CitizenReportData;
use App\Modules\Reporting\DTOs\CitizenReportSummaryData;
use App\Modules\Reporting\DTOs\ReportTypeData;
use App\Modules\Reporting\DTOs\TimelineEntryData;
use App\Modules\Reporting\Models\Report;
use App\Modules\Reporting\Models\ReportAttachment;
use App\Modules\Reporting\Models\ReportTimeline;
use App\Modules\Reporting\Models\ReportType;
use Illuminate\Support\Str;

/** The caller's own reports (FR-010). Every lookup is scoped by `reporter_id` first, anonymous ones included. */
final class CitizenReportQuery
{
    /**
     * @param  list<string>|null  $statuses  null = no status filter
     * @return array{items: list<CitizenReportSummaryData>, total: int}
     */
    public function page(string $reporterId, ?array $statuses, ?string $source, bool $oldestFirst, int $page, int $perPage): array
    {
        $query = Report::query()->where('reporter_id', $reporterId)
            ->when($statuses !== null, fn ($q) => $q->whereIn('current_status', $statuses))
            ->when($source !== null, fn ($q) => $q->where('source', $source));
        $total = (clone $query)->count();
        $direction = $oldestFirst ? 'asc' : 'desc';
        $rows = $query->with('type')->orderBy('created_at', $direction)->orderBy('id', $direction)
            ->forPage($page, $perPage)->get();

        return [
            'items' => $rows->map(fn (Report $r): CitizenReportSummaryData => new CitizenReportSummaryData(
                $r->id, self::type($r->type), $r->source, $r->current_status, $r->is_anonymous, $r->location_text, $r->created_at, $r->updated_at,
            ))->values()->all(),
            'total' => $total,
        ];
    }

    public function find(string $reporterId, string $reportId): ?CitizenReportData
    {
        if (! Str::isUuid($reportId)) {
            return null;
        }
        $report = Report::query()->where('reporter_id', $reporterId)->whereKey($reportId)
            ->with(['type', 'timeline', 'attachments'])->first();

        return $report === null ? null : self::detail($report);
    }

    public static function detail(Report $report): CitizenReportData
    {
        return new CitizenReportData(
            id: $report->id,
            type: self::type($report->type),
            source: $report->source,
            status: $report->current_status,
            isAnonymous: $report->is_anonymous,
            description: $report->description,
            location: $report->location === null ? null : ['latitude' => $report->location->latitude, 'longitude' => $report->location->longitude],
            locationText: $report->location_text,
            createdAt: $report->created_at,
            timeline: $report->timeline->map(fn (ReportTimeline $t): TimelineEntryData => new TimelineEntryData($t->status, $t->changed_at))->values()->all(),
            attachments: $report->attachments->map(fn (ReportAttachment $a): AttachmentData => new AttachmentData(
                $a->id, $a->report_id, $a->file_type, $a->mime_type, $a->size_bytes, $a->uploaded_at,
            ))->values()->all(),
            severity: $report->severity,
            closeReason: $report->current_status === 'closed' ? $report->close_reason : null,
            closedAt: $report->closed_at,
            updatedAt: $report->updated_at,
        );
    }

    private static function type(ReportType $type): ReportTypeData
    {
        return new ReportTypeData($type->id, $type->category, $type->name, $type->responsible_authority);
    }
}
