<?php

namespace App\Modules\Reporting\Actions;

use App\Modules\Reporting\DTOs\CitizenReportData;
use App\Modules\Reporting\DTOs\SosReportResultData;
use App\Modules\Reporting\DTOs\TimelineEntryData;
use App\Modules\Reporting\Enums\SeededReportType;
use App\Modules\Reporting\Events\ReportCreated;
use App\Modules\Reporting\Models\Report;
use App\Modules\Reporting\Models\ReportTimeline;
use App\Modules\Reporting\Queries\ReportTypeQuery;
use App\Support\Idempotency\IdempotencyStore;
use Illuminate\Support\Facades\DB;
use MatanYadaev\EloquentSpatial\Enums\Srid;
use MatanYadaev\EloquentSpatial\Objects\Point;
use RuntimeException;

/**
 * FR-006 SOS report, created only after the client-side countdown (D-09). Always identified (FR-009),
 * the seeded SOS type (D-25), `severity = critical` (D-11) and its queue score (FR-022, S5 Q1). The
 * `Idempotency-Key` replays the same report for 24 h (D-10); the key is remembered only after the
 * transaction committed.
 */
final readonly class CreateSosReportAction
{
    private const SEVERITY = 'critical';

    public function __construct(
        private ReportTypeQuery $types,
        private IdempotencyStore $keys,
        private GetMyReportAction $reports,
    ) {}

    /** @param  array{latitude: float, longitude: float}|null  $location */
    public function handle(string $citizenId, string $idempotencyKey, ?array $location): SosReportResultData
    {
        $created = null;
        [$id, $replayed] = $this->keys->once('sos', $citizenId, $idempotencyKey, function () use ($citizenId, $location, &$created): string {
            $created = $this->create($citizenId, $location);

            return $created->id;
        });

        if ($replayed || $created === null) {
            return new SosReportResultData($this->reports->handle($citizenId, $id), true);
        }

        return new SosReportResultData($created, false);
    }

    /** @param  array{latitude: float, longitude: float}|null  $location */
    private function create(string $citizenId, ?array $location): CitizenReportData
    {
        $sos = SeededReportType::Sos;
        $type = $this->types->findByName($sos->value)
            ?? throw new RuntimeException('The seeded SOS report type is missing.');

        return DB::transaction(function () use ($citizenId, $location, $type, $sos): CitizenReportData {
            $report = Report::query()->create([
                'reporter_id' => $citizenId,
                'report_type_id' => $type->id,
                'source' => 'sos',
                'is_anonymous' => false,
                'description' => null,
                'location' => $location === null ? null : new Point($location['latitude'], $location['longitude'], Srid::WGS84),
                'location_text' => null,
                'severity' => self::SEVERITY,
                'priority_score' => $sos->priorityScore(self::SEVERITY),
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
                isAnonymous: false,
                description: null,
                location: $location,
                locationText: null,
                createdAt: $report->created_at,
                timeline: [new TimelineEntryData($timeline->status, $timeline->changed_at)],
                severity: self::SEVERITY,
            );
        });
    }
}
