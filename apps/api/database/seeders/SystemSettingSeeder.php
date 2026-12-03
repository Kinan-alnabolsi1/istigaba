<?php

namespace Database\Seeders;

use App\Modules\Settings\Enums\SettingKey;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Production seeder for `system_settings` (FR-036, docs/seed-proposal.md): one row per SettingKey with its
 * default and a technical description. A row that exists is never changed, so admin values survive.
 */
final class SystemSettingSeeder extends Seeder
{
    public function run(): void
    {
        DB::table('system_settings')->insertOrIgnore(array_map(
            fn (SettingKey $key) => ['key' => $key->value, 'value' => $key->default(), 'description' => $key->description()],
            SettingKey::cases(),
        ));
    }
}
