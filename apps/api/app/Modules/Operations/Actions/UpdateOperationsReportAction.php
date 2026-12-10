<?php

namespace App\Modules\Operations\Actions;

use App\Modules\Audit\Actions\RecordAuditEntryAction;
use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\Enums\AuditAction;
use App\Modules\Operations\DTOs\LockedReportData;
use App\Modules\Operations\DTOs\OperationsReportData;
use App\Modules\Operations\DTOs\ReportChangesData;
use App\Modules\Operations\Events\ReportStatusChanged;
use App\Modules\Operations\Exceptions\ReportClosed;
use App\Modules\Operations\Queries\OperationsReportQuery;
use App\Modules\Operations\Queries\ReportWorkflowQuery;
use App\Modules\Reporting\Actions\FindReportTypeAction;
use App\Modules\Reporting\Enums\SeededReportType;
use App\Modules\Reporting\Exceptions\SosTypeNotAllowed;
use App\Support\Priority\PriorityMatrix;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * FR-024 operator edit (S6-D12). Never on a closed report (409 `report_closed`, D-28). Writes only the fields
 * whose value changes, recalculates the advisory score when the type or severity changes (FR-022, S6-D3),
 * and records one `report.edit` audit row with the old and new values of those fields (NFR-010, H4). No
 * status change, no timeline row, no reporter notification; operations get `report.status_changed`.
 */
final readonly class UpdateOperationsReportAction
{
    public function __construct(
        private ReportWorkflowQuery $workflow,
        private OperationsReportQuery $reports,
        private FindReportTypeAction $types,
        private RecordAuditEntryAction $audit,
    ) {}

    public function handle(string $reportId, ReportChangesData $changes, string $dispatcherId, ?string $ip): OperationsReportData
    {
        return DB::transaction(function () use ($reportId, $changes, $dispatcherId, $ip): OperationsReportData {
            $report = $this->workflow->lock($reportId) ?? throw new ModelNotFoundException;
            if ($report->status === 'closed') {
                throw new ReportClosed;
            }

            [$old, $new] = $this->diff($report, $changes);
            if ($new !== []) {
                $at = CarbonImmutable::now();
                $this->workflow->updateFields($report->id, $new, $at);
                $this->audit->handle(new AuditEntryData(
                    action: AuditAction::ReportEdit,
                    entityType: 'report',
                    entityId: $report->id,
                    actorId: $dispatcherId,
                    oldValue: $old,
                    newValue: $new,
                    ipAddress: $ip,
                ));
                event(new ReportStatusChanged(
                    $report->id, $report->status, $report->status, $at->toIso8601ZuluString(), 'Dispatcher',
                    array_key_exists('severity', $new) ? $new['severity'] : $report->severity,
                    array_key_exists('location', $new) ? $new['location'] : $report->location,
                ));
            }

            return $this->reports->find($report->id) ?? throw new ModelNotFoundException;
        });
    }

    /** @return array{0: array<string, mixed>, 1: array<string, mixed>} old and new values of the changed columns */
    private function diff(LockedReportData $report, ReportChangesData $changes): array
    {
        $fields = $changes->fields;
        $current = [
            'report_type_id' => $report->reportTypeId,
            'severity' => $report->severity,
            'description' => $report->description,
            'location' => $report->location,
            'location_text' => $report->locationText,
            'administrative_area' => $report->administrativeArea,
        ];
        $typeName = $report->reportTypeName;
        if (array_key_exists('report_type_id', $fields) && $fields['report_type_id'] !== $report->reportTypeId) {
            $type = $this->types->handle($fields['report_type_id'])
                ?? throw ValidationException::withMessages(['report_type_id' => [(string) trans('validation.exists', ['attribute' => 'report_type_id'])]]);
            if ($type->name === SeededReportType::Sos->value) {
                throw new SosTypeNotAllowed;
            }
            $typeName = $type->name;
        }

        $old = [];
        $new = [];
        foreach ($fields as $column => $value) {
            if ($value !== $current[$column]) {
                $old[$column] = $current[$column];
                $new[$column] = $value;
            }
        }
        if (array_key_exists('report_type_id', $new) || array_key_exists('severity', $new)) {
            $score = PriorityMatrix::score(
                (int) ($new['report_type_id'] ?? $report->reportTypeId),
                $typeName,
                array_key_exists('severity', $new) ? $new['severity'] : $report->severity,
            );
            if ($score !== $report->priorityScore) {
                $old['priority_score'] = $report->priorityScore;
                $new['priority_score'] = $score;
            }
        }

        return [$old, $new];
    }
}
