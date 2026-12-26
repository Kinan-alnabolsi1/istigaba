<?php

namespace App\Modules\Operations\Actions;

use App\Modules\Audit\Actions\RecordAuditEntryAction;
use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\Enums\AuditAction;
use App\Modules\Operations\DTOs\StatisticsFilterData;
use App\Modules\Operations\Exports\PdfTable;
use App\Modules\Operations\Exports\Spreadsheet;
use App\Modules\Operations\Queries\StatisticsQuery;
use Carbon\CarbonImmutable;

final readonly class ExportReportsAction
{
    public function __construct(private StatisticsQuery $query, private GetStatisticsOverviewAction $overview, private RecordAuditEntryAction $audit) {}

    public function handle(StatisticsFilterData $filters, string $dataset, string $format, string $actor): string
    {
        $rows = $dataset === 'statistics' ? $this->indicators($filters) : $this->listRows($filters);
        $bytes = $format === 'pdf' ? (new PdfTable)->render($rows) : (new Spreadsheet)->render($rows);
        $this->audit->handle(new AuditEntryData(AuditAction::ReportExport, 'reports', actorId: $actor, newValue: compact('dataset', 'format')));

        return $bytes;
    }

    /** @return iterable<list<string|int|float>> */
    private function indicators(StatisticsFilterData $filters): iterable
    {
        $metrics = $this->overview->handle($filters);
        yield ['Indicator', 'Group', 'Value'];
        yield ['Total reports', 'All', $metrics['total_reports']];
        yield ['Average response (s)', 'First departure', $metrics['avg_response_time_seconds'] ?? 'N/A'];
        yield ['Confirmation rate', 'Structured reason needed', 'N/A'];
        foreach (['by_category' => 'Category', 'by_severity' => 'Severity', 'by_source' => 'Source', 'by_status' => 'Status'] as $key => $name) {
            foreach ($metrics[$key] as $group => $count) {
                yield [$name, (string) $group, (int) $count];
            }
        }
    }

    /** Project only controlled dimensions. Never serialize the report itself.
     * @return iterable<list<string|int|float>>
     */
    private function listRows(StatisticsFilterData $filters): iterable
    {
        yield ['Date (UTC)', 'Category', 'Status', 'Severity', 'Source', 'Response (s)'];
        foreach ($this->query->reportRows($filters) as $row) {
            yield [CarbonImmutable::parse($row->created_at)->utc()->toDateString(), (string) $row->category, (string) $row->status, (string) $row->severity, (string) $row->source, $row->seconds === null ? 'N/A' : round((float) $row->seconds, 3)];
        }
    }
}
