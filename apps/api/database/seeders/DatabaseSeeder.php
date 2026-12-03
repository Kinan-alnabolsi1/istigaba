<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Production seeds: roles, permissions and the role map (IdentitySeeder), the first administrator from
     * env (FirstAdminSeeder), report types and system settings (S2). Demo accounts only when APP_ENV=local;
     * elsewhere run `php artisan db:seed --class=DemoSeeder` explicitly (never in production).
     */
    public function run(): void
    {
        $this->call([
            IdentitySeeder::class,
            FirstAdminSeeder::class,
            ReportTypeSeeder::class,
            SystemSettingSeeder::class,
        ]);

        if (app()->environment('local')) {
            $this->call(DemoSeeder::class);
        }
    }
}
