<?php

namespace App\Modules\Reporting\Actions;

use App\Modules\Reporting\DTOs\AiBotReportData;
use App\Modules\Reporting\DTOs\CitizenReportData;
use App\Modules\Reporting\DTOs\TimelineEntryData;
use App\Modules\Reporting\Enums\SeededReportType;
use App\Modules\Reporting\Events\ReportCreated;
use App\Modules\Reporting\Exceptions\SosTypeNotAllowed;
use App\Modules\Reporting\Models\Report;
use App\Modules\Reporting\Models\ReportTimeline;
use App\Modules\Reporting\Queries\ReportTypeQuery;
use App\Support\Priority\PriorityMatrix;
use Illuminate\Support\Facades\DB;
use MatanYadaev\EloquentSpatial\Enums\Srid;
use MatanYadaev\EloquentSpatial\Objects\Point;
use RuntimeException;

/**
 * The report behind a confirmed AI draft (FR-017, S8 A6): `source = ai_bot`, status `received`, the citizen's
 * anonymity choice, the confirmed description, severity, device location and location text, the FR-022
 * score from PriorityMatrix (A-5), the first timeline row and `report.created` after commit (R-EVT).
 * Called by the AiDrafts confirm action inside its transaction (this one nests as a savepoint).
 */
final readonly class CreateAiBotReportAction
{
    public function __construct(private ReportTypeQuery $types) {}

    public function handle(AiBotReportData $data): CitizenReportData
    {
        $type = $this->types->find($data->reportTypeId) ?? throw new RuntimeException('The AI report type does not exist.');
        if ($type->name === SeededReportType::Sos->value) {
            throw new SosTypeNotAllowed;
        }

        return DB::transaction(function () use ($data, $type): CitizenReportData {
            $location = $data->location;
            $report = Report::query()->create([
                'reporter_id' => $data->citizenId,
                'report_type_id' => $type->id,
                'source' => 'ai_bot',
                'is_anonymous' => $data->isAnonymous,
                'description' => $data->description,
                'location' => $location === null ? null : new Point($location['latitude'], $location['longitude'], Srid::WGS84),
                'location_text' => $data->locationText,
                'severity' => $data->severity,
                'priority_score' => PriorityMatrix::score($type->id, $type->name, $data->severity),
                'current_status' => 'received',
            ]);
            $timeline = ReportTimeline::query()->create([
                'report_id' => $report->id,
                'status' => $report->current_status,
                'changed_at' => $report->created_at,
            ]);

            event(new ReportCreated($report->id));

            return new CitizenReportData(
                id: $report->id,
                type: $type,
                source: $report->source,
                status: $report->current_status,
                isAnonymous: $data->isAnonymous,
                description: $data->description,
                location: $location,
                locationText: $data->locationText,
                createdAt: $report->created_at,
                timeline: [new TimelineEntryData($timeline->status, $timeline->changed_at)],
                attachments: [],
                severity: $data->severity,
            );
        });
    }
}
