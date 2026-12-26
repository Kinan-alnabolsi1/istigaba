<?php

namespace App\Modules\Notifications\Queries;

use App\Modules\Notifications\DTOs\AreaAlertData;
use App\Modules\Notifications\DTOs\CreateAlertData;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class AreaAlertQuery
{
    public function insert(CreateAlertData $data, string $actor, CarbonImmutable $now): string
    {
        $id = (string) Str::uuid();
        DB::insert('INSERT INTO geographic_alerts (id, created_by, title, hazard_description, center, radius_m, created_at)
            VALUES (?, ?, ?, ?, ST_SetSRID(ST_MakePoint(?, ?),4326)::geography, ?, ?)',
            [$id, $actor, $data->title, $data->description, $data->longitude, $data->latitude, $data->radius, $now->format('Y-m-d H:i:s.uP')]);

        return $id;
    }

    /** @return list<string> */
    public function recipients(CreateAlertData $data, CarbonImmutable $at, int $minutes): array
    {
        return DB::table('users')->where('is_active', true)->where('location_consent', true)
            ->whereBetween('location_updated_at', [$at->subMinutes($minutes)->format('Y-m-d H:i:s.uP'), $at->format('Y-m-d H:i:s.uP')])
            ->whereRaw('ST_DWithin(last_known_location, ST_SetSRID(ST_MakePoint(?, ?),4326)::geography, ?)', [$data->longitude, $data->latitude, $data->radius])
            ->orderBy('id')->pluck('id')->all();
    }

    /** @param list<string> $snapshot
     * @return list<string>
     */
    public function pending(string $id, array $snapshot): array
    {
        // Serialize retries of this alert. Hold user locks until the notification writes commit.
        DB::table('geographic_alerts')->where('id', $id)->lockForUpdate()->firstOrFail();

        return DB::table('users')->whereIn('id', $snapshot)->where('is_active', true)->where('location_consent', true)
            ->whereNotExists(fn (Builder $q) => $q->selectRaw('1')->from('notifications')->whereColumn('notifications.user_id', 'users.id')->where('alert_id', $id))
            ->orderBy('id')->lockForUpdate()->pluck('id')->all();
    }

    private function base(bool $operations): Builder
    {
        $q = DB::table('geographic_alerts as a')->select(['a.id', 'a.title', 'a.hazard_description', 'a.radius_m', 'a.created_at'])
            ->selectRaw('ST_X(a.center::geometry) as longitude, ST_Y(a.center::geometry) as latitude');
        if ($operations) {
            $q->join('users as staff', 'staff.id', '=', 'a.created_by')->addSelect(['a.created_by', 'staff.full_name']);
        }

        return $q;
    }

    public function one(string $id, bool $operations): AreaAlertData
    {
        if (! Str::isUuid($id)) {
            throw new ModelNotFoundException;
        }

        return self::map($this->base($operations)->where('a.id', $id)->firstOrFail());
    }

    /** @return array{items:list<AreaAlertData>,total:int} */
    public function page(?string $userId, int $page, int $size): array
    {
        $query = $this->base($userId === null);
        if ($userId !== null) {
            $query->whereExists(fn (Builder $q) => $q->selectRaw('1')->from('notifications as n')
                ->whereColumn('n.alert_id', 'a.id')->where('n.type', 'geographic_alert')->where('n.user_id', $userId));
        }
        $total = (clone $query)->count();
        $rows = $query->orderByDesc('a.created_at')->orderByDesc('a.id')->forPage($page, $size)->get();

        return ['items' => $rows->map(self::map(...))->values()->all(), 'total' => $total];
    }

    private static function map(object $r): AreaAlertData
    {
        return new AreaAlertData($r->id, $r->title, $r->hazard_description, (float) $r->latitude, (float) $r->longitude, (int) $r->radius_m, CarbonImmutable::parse($r->created_at)->utc()->toIso8601ZuluString(), $r->created_by ?? null, $r->full_name ?? null);
    }
}
