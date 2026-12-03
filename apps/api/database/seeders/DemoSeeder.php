<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use RuntimeException;

/**
 * Dev-only demo accounts (S2 Q17), for browser checks and Track B: one Dispatcher, one field unit per type
 * (Damascus coordinates) each with a representative (the last one deactivated), and two Citizens. All share
 * the password from env DEMO_USER_PASSWORD, which is never committed.
 *
 * DatabaseSeeder calls it only when APP_ENV=local; otherwise run it explicitly:
 * `php artisan db:seed --class=DemoSeeder`. Refuses production; skips without a password of 8+ characters.
 * Idempotent: units are matched by name and users by email. No reports (S3+).
 */
final class DemoSeeder extends Seeder
{
    /** @var list<array{name: string, type: string, lat: float, lng: float, rep: string, rep_name: string, active: bool}> */
    public const UNITS = [
        ['name' => 'شرطة المزة 2', 'type' => 'شرطة', 'lat' => 33.5090, 'lng' => 36.2466, 'rep' => 'police.rep@demo.istigaba.test', 'rep_name' => 'ريم الحسن', 'active' => true],
        ['name' => 'دفاع مدني المزة 1', 'type' => 'دفاع مدني', 'lat' => 33.5080, 'lng' => 36.2610, 'rep' => 'civil.rep@demo.istigaba.test', 'rep_name' => 'خالد العلي', 'active' => true],
        ['name' => 'إسعاف المواساة 2', 'type' => 'إسعاف', 'lat' => 33.5102, 'lng' => 36.2571, 'rep' => 'ambulance.rep@demo.istigaba.test', 'rep_name' => 'باسل عمران', 'active' => true],
        ['name' => 'مرور المزة 1', 'type' => 'مرور', 'lat' => 33.4995, 'lng' => 36.2390, 'rep' => 'traffic.rep@demo.istigaba.test', 'rep_name' => 'فادي نصر', 'active' => false],
    ];

    /** @var list<array{email: string, name: string, role: string, phone: string|null}> */
    public const PEOPLE = [
        ['email' => 'dispatcher@demo.istigaba.test', 'name' => 'ليلى حداد', 'role' => 'Dispatcher', 'phone' => null],
        ['email' => 'citizen1@demo.istigaba.test', 'name' => 'سارة أحمد', 'role' => 'Citizen', 'phone' => '+963900000101'],
        ['email' => 'citizen2@demo.istigaba.test', 'name' => 'مازن خوري', 'role' => 'Citizen', 'phone' => '+963900000102'],
    ];

    public function run(): void
    {
        if (app()->environment('production')) {
            throw new RuntimeException('DemoSeeder: demo accounts are never created in production.');
        }

        $password = (string) config('istigaba.demo_user_password');
        if (mb_strlen($password) < 8) {
            $this->command?->warn('DemoSeeder skipped: set DEMO_USER_PASSWORD (8+ characters) in .env.');

            return;
        }

        $roles = DB::table('roles')->pluck('id', 'name');
        if (! isset($roles['Field Unit Representative'])) {
            throw new RuntimeException('DemoSeeder: run IdentitySeeder first.');
        }
        $hash = Hash::make($password);

        DB::transaction(function () use ($roles, $hash): void {
            foreach (self::UNITS as $unit) {
                $unitId = DB::table('field_units')->where('name', $unit['name'])->value('id')
                    ?? DB::table('field_units')->insertGetId([
                        'name' => $unit['name'],
                        'unit_type' => $unit['type'],
                        'availability' => 'available',
                        'location' => DB::raw(sprintf("ST_GeogFromText('SRID=4326;POINT(%F %F)')", $unit['lng'], $unit['lat'])),
                        'location_updated_at' => now(),
                    ]);

                $this->user($unit['rep'], $unit['rep_name'], (int) $roles['Field Unit Representative'], $hash, null, (int) $unitId, $unit['active']);
            }

            foreach (self::PEOPLE as $person) {
                $this->user($person['email'], $person['name'], (int) $roles[$person['role']], $hash, $person['phone'], null, true);
            }
        });
    }

    private function user(string $email, string $name, int $roleId, string $hash, ?string $phone, ?int $unitId, bool $active): void
    {
        if (DB::table('users')->where('email', $email)->exists()) {
            return;
        }

        DB::table('users')->insert([
            'role_id' => $roleId,
            'field_unit_id' => $unitId,
            'full_name' => $name,
            'email' => $email,
            'phone' => $phone,
            'password_hash' => $hash,
            'is_active' => $active,
            'location_consent' => false,
        ]);
    }
}
