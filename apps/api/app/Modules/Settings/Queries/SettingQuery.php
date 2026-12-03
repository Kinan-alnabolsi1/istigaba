<?php

namespace App\Modules\Settings\Queries;

use App\Modules\Settings\DTOs\SettingData;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/** Settings with the StaffRef of their last editor (FR-036). */
final class SettingQuery
{
    /** @return list<SettingData> */
    public function all(): array
    {
        return $this->base()
            ->orderBy('system_settings.key')
            ->get()
            ->map(fn (object $row): SettingData => self::map($row))
            ->values()
            ->all();
    }

    public function find(string $key): ?SettingData
    {
        $row = $this->base()->where('system_settings.key', $key)->first();

        return $row === null ? null : self::map($row);
    }

    /** @return array<string, string> key => value */
    public function values(): array
    {
        /** @var array<string, string> */
        return DB::table('system_settings')->pluck('value', 'key')->map(fn ($v): string => (string) $v)->all();
    }

    private function base(): Builder
    {
        return DB::table('system_settings')
            ->leftJoin('users', 'users.id', '=', 'system_settings.updated_by')
            ->select([
                'system_settings.key', 'system_settings.value', 'system_settings.description',
                'system_settings.updated_by', 'system_settings.updated_at', 'users.full_name as editor_name',
            ]);
    }

    private static function map(object $row): SettingData
    {
        return new SettingData(
            key: (string) $row->key,
            value: (string) $row->value,
            description: $row->description === null ? null : (string) $row->description,
            updatedBy: $row->updated_by === null ? null : ['id' => (string) $row->updated_by, 'full_name' => (string) $row->editor_name],
            updatedAt: CarbonImmutable::parse((string) $row->updated_at),
        );
    }
}
