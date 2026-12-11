<?php

namespace App\Modules\Integration\Queries;

use App\Modules\Integration\DTOs\SimulatedIntegrationLogData;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use stdClass;

/** `simulated_integration_logs` (FR-039). Append-only from the application's side. */
final class SimulatedIntegrationQuery
{
    /**
     * The operations projection sent to the authority: report and unit facts, **never** a reporter field, for
     * anonymous and identified reports alike (H1, H3 spirit: nothing about a person leaves the platform).
     *
     * @return array{authority: string, payload: array<string, mixed>}|null
     */
    public function payloadFor(string $assignmentId): ?array
    {
        $row = DB::table('assignments as a')
            ->join('reports as r', 'r.id', '=', 'a.report_id')
            ->join('report_types as t', 't.id', '=', 'r.report_type_id')
            ->join('field_units as u', 'u.id', '=', 'a.field_unit_id')
            ->where('a.id', $assignmentId)
            ->select(['a.id', 'a.report_id', 'a.assigned_at', 'r.severity', 'r.current_status', 'r.source', 'r.location_text', 'r.administrative_area',
                't.category', 't.name as type_name', 't.responsible_authority', 'u.name as unit_name', 'u.unit_type'])
            ->selectRaw('ST_Y(r.location::geometry) AS latitude, ST_X(r.location::geometry) AS longitude')
            ->first();
        if ($row === null) {
            return null;
        }

        return [
            'authority' => (string) $row->responsible_authority,
            'payload' => [
                'assignment_id' => (string) $row->id,
                'report_id' => (string) $row->report_id,
                'report_type' => ['category' => (string) $row->category, 'name' => (string) $row->type_name],
                'source' => (string) $row->source,
                'severity' => $row->severity === null ? null : (string) $row->severity,
                'status' => (string) $row->current_status,
                'location' => $row->latitude === null ? null : ['latitude' => (float) $row->latitude, 'longitude' => (float) $row->longitude],
                'location_text' => $row->location_text === null ? null : (string) $row->location_text,
                'administrative_area' => $row->administrative_area === null ? null : (string) $row->administrative_area,
                'field_unit' => ['name' => (string) $row->unit_name, 'unit_type' => (string) $row->unit_type],
                'assigned_at' => CarbonImmutable::parse((string) $row->assigned_at)->utc()->format('Y-m-d\TH:i:s\Z'),
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $request
     * @param  array<string, mixed>  $response
     */
    public function insert(string $assignmentId, string $authority, array $request, array $response): void
    {
        DB::table('simulated_integration_logs')->insert([
            'assignment_id' => $assignmentId,
            'authority' => mb_substr($authority, 0, 100),
            'request_payload' => json_encode($request, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            'response_payload' => json_encode($response, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            'created_at' => now(),
        ]);
    }

    /** @return array{items: list<SimulatedIntegrationLogData>, total: int} newest first */
    public function page(?string $assignmentId, int $page, int $perPage): array
    {
        $query = DB::table('simulated_integration_logs')
            ->when($assignmentId !== null, fn ($q) => $q->where('assignment_id', $assignmentId));
        $total = (clone $query)->count();
        $rows = $query->orderByDesc('created_at')->orderByDesc('id')->forPage($page, $perPage)->get();

        return ['items' => $rows->map(fn (stdClass $r): SimulatedIntegrationLogData => new SimulatedIntegrationLogData(
            (int) $r->id,
            (string) $r->assignment_id,
            (string) $r->authority,
            self::json($r->request_payload),
            self::json($r->response_payload),
            CarbonImmutable::parse((string) $r->created_at),
        ))->values()->all(), 'total' => $total];
    }

    /** @return array<string, mixed>|null */
    private static function json(mixed $value): ?array
    {
        if ($value === null) {
            return null;
        }
        $decoded = json_decode((string) $value, true);

        return is_array($decoded) ? $decoded : null;
    }
}
