<?php

namespace App\Modules\Reporting\Actions;

use App\Modules\Reporting\DTOs\CitizenReportData;
use App\Modules\Reporting\DTOs\ManualReportData;
use App\Modules\Reporting\Enums\SeededReportType;
use App\Modules\Reporting\Events\ReportCreated;
use App\Modules\Reporting\Exceptions\SosTypeNotAllowed;
use App\Modules\Reporting\Models\Report;
use App\Modules\Reporting\Models\ReportTimeline;
use App\Modules\Reporting\Queries\ReportTypeQuery;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use MatanYadaev\EloquentSpatial\Enums\Srid;
use MatanYadaev\EloquentSpatial\Objects\Point;

final class CreateManualReportAction
{
    public function __construct(private readonly ReportTypeQuery $types) {}

    public function handle(string $citizenId, ManualReportData $data): CitizenReportData
    {
        return DB::transaction(function () use ($citizenId, $data): CitizenReportData {
            $type = $this->types->find($data->reportTypeId);
            if ($type === null) {
                throw ValidationException::withMessages([
                    'report_type_id' => trans('validation.exists', ['attribute' => trans('validation.attributes.report_type_id')]),
                ]);
            }
            if ($type->name === SeededReportType::Sos->value) {
                throw new SosTypeNotAllowed;
            }

            $location = $data->location;
            $report = Report::query()->create([
                'reporter_id' => $citizenId,
                'report_type_id' => $type->id,
                'source' => 'manual',
                'is_anonymous' => $data->isAnonymous,
                'description' => $data->description,
                'location' => $location === null ? null : new Point($location['latitude'], $location['longitude'], Srid::WGS84),
                'location_text' => $data->locationText,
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
                changedAt: $timeline->changed_at,
            );
        });
    }
}
