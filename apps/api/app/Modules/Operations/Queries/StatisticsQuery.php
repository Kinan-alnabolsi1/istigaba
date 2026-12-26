<?php

namespace App\Modules\Operations\Queries;

use App\Modules\Operations\DTOs\StatisticsFilterData;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use stdClass;

final class StatisticsQuery
{
    private function filtered(StatisticsFilterData $filters): Builder
    {
        $q = DB::table('reports as r')->join('report_types as t', 't.id', '=', 'r.report_type_id');
        foreach (['r.administrative_area' => $filters->area, 't.category' => $filters->category] as $column => $value) {
            if ($value !== null) {
                $q->where($column, $value);
            }
        }
        if ($filters->from !== null) {
            $q->where('r.created_at', '>=', $filters->from->toISOString());
        }
        if ($filters->to !== null) {
            $q->where('r.created_at', '<=', $filters->to->toISOString());
        }

        return $q;
    }

    /** A cancelled assignment can still be the first unit that actually departed. */
    private function cohort(StatisticsFilterData $filters): Builder
    {
        $departures = DB::table('assignments')->select('report_id')->selectRaw('min(en_route_at) as first_departure')
            ->whereNotNull('en_route_at')->groupBy('report_id');

        return $this->filtered($filters)->leftJoinSub($departures, 'a', 'a.report_id', '=', 'r.id')
            ->select(['r.current_status as status', 'r.source', 't.category', 'r.created_at'])
            ->selectRaw("coalesce(r.severity::text,'unclassified') as severity, extract(epoch from (a.first_departure-r.created_at)) as seconds");
    }

    /** @return list<stdClass> */
    public function groups(StatisticsFilterData $filters): array
    {
        $columns = ['status', 'category', 'severity', 'source'];

        return DB::query()->fromSub($this->cohort($filters), 'cohort')->select($columns)
            ->selectRaw('count(*) as n, count(seconds) as responses, sum(seconds) as seconds')
            ->groupBy(...$columns)->orderBy('category')->orderBy('status')->get()->all();
    }

    /** @return iterable<stdClass> */
    public function reportRows(StatisticsFilterData $filters): iterable
    {
        return $this->cohort($filters)->orderByDesc('r.created_at')->orderBy('r.id')->cursor();
    }

    /** Equal latitude bands with longitude scaled by the band centre. Clip polar and dateline edges.
     * @return list<array{center:array{latitude:float,longitude:float},count:int}>
     */
    public function cells(StatisticsFilterData $filters, int $metres): array
    {
        $height = 180 / ceil(180 * 111195 / $metres);
        $points = $this->filtered($filters)->whereNotNull('r.location')
            ->selectRaw('ST_Y(r.location::geometry) AS lat, ST_X(r.location::geometry) AS lon, ?::float8 AS dy', [$height]);
        $bands = DB::query()->fromSub($points, 'points')
            ->selectRaw('lon, least(90-dy/2, (floor((lat+90)/dy)+0.5)*dy-90) as y');
        $widths = DB::query()->fromSub($bands, 'bands')
            ->selectRaw('lon, y, 360.0/greatest(1,ceil(360*111195*cos(radians(y))/?::float8)) as dx', [$metres]);

        return DB::query()->fromSub($widths, 'widths')
            ->selectRaw('y, least(180-dx/2, (floor((lon+180)/dx)+0.5)*dx-180) as x, count(*) as n')
            ->groupBy('y', 'x')->orderBy('y')->orderBy('x')->get()
            ->map(static fn (stdClass $row): array => ['center' => ['latitude' => (float) $row->y, 'longitude' => (float) $row->x], 'count' => (int) $row->n])->values()->all();
    }
}
