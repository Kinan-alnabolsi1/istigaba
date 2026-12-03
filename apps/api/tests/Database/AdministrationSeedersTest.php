<?php

use Database\Seeders\DatabaseSeeder;
use Database\Seeders\DemoSeeder;
use Database\Seeders\ReportTypeSeeder;
use Database\Seeders\SystemSettingSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/* S2 seeds (docs/plans/S2.md §5, B5; Q1, Q17). */

uses(RefreshDatabase::class);

/*
| Copied from docs/seed-proposal.md on 2026-12-03 (Arabic strings exactly as in FR-008), plus the SOS type
| with the owner's category (S2 Q1). Kept as a fixed list on purpose: a change to the seed must change this
| test too (rev 3 change 5).
*/
const S2_REPORT_TYPES = [
    ['الطوارئ المدنية', 'حريق', 'الدفاع المدني'],
    ['الطوارئ المدنية', 'تسرب غاز', 'الدفاع المدني'],
    ['الطوارئ المدنية', 'انهيار', 'الدفاع المدني'],
    ['الطوارئ المدنية', 'فيضان', 'الدفاع المدني'],
    ['الحوادث المرورية', 'حادث مروري', 'المرور والإسعاف'],
    ['البلاغات الأمنية', 'سرقة', 'الشرطة'],
    ['البلاغات الأمنية', 'نشاط مشبوه', 'الشرطة'],
    ['البلاغات الأمنية', 'تحرش', 'الشرطة'],
    ['البلاغات الأمنية', 'ابتزاز', 'الشرطة'],
    ['البلاغات الأمنية', 'مفقود', 'الشرطة'],
    ['المخاطر الصحية', 'حالة صحية طارئة', 'الإسعاف / الصحة'],
    ['المخاطر الصحية', 'خطر صحي', 'الإسعاف / الصحة'],
    ['طوارئ عامة', 'SOS عام', 'غرفة العمليات / الطوارئ العامة'],
];

/** The same four strings as @istigaba/config FIELD_UNIT_TYPES (pinned there to the DBML note). */
const S2_FIELD_UNIT_TYPES = ['شرطة', 'دفاع مدني', 'إسعاف', 'مرور'];

/** @return list<array{0: string, 1: string, 2: string}> */
function seededReportTypes(): array
{
    return DB::table('report_types')->orderBy('id')->get()
        ->map(fn ($t) => [$t->category, $t->name, $t->responsible_authority])->all();
}

describe('report types', function () {
    it('FR-008 D-25 seeds exactly the 12 FR-008 types and the SOS type', function () {
        $this->seed(ReportTypeSeeder::class);

        expect(seededReportTypes())->toEqualCanonicalizing(S2_REPORT_TYPES);
    })->group('FR-008', 'D-25');

    it('FR-008 re-seeding is idempotent', function () {
        $this->seed(ReportTypeSeeder::class);
        $this->seed(ReportTypeSeeder::class);

        expect(DB::table('report_types')->count())->toBe(13);
    })->group('FR-008');

    it('FR-008 FR-036 a re-seed never recreates a type an administrator renamed, nor resets an edited authority', function () {
        $this->seed(ReportTypeSeeder::class);
        DB::table('report_types')->where('name', 'حريق')->update(['name' => 'حرائق']);
        DB::table('report_types')->where('name', 'SOS عام')->update(['responsible_authority' => 'غرفة العمليات']);

        $this->seed(ReportTypeSeeder::class);

        expect(DB::table('report_types')->count())->toBe(13)
            ->and(DB::table('report_types')->where('name', 'حريق')->exists())->toBeFalse()
            ->and(DB::table('report_types')->where('name', 'SOS عام')->value('responsible_authority'))->toBe('غرفة العمليات');
    })->group('FR-008', 'FR-036');

    it('D-25 a re-seed restores a missing SOS type, and only that', function () {
        $this->seed(ReportTypeSeeder::class);
        DB::table('report_types')->where('name', 'SOS عام')->delete();
        DB::table('report_types')->where('name', 'خطر صحي')->delete();

        $this->seed(ReportTypeSeeder::class);

        expect(DB::table('report_types')->where('name', 'SOS عام')->value('category'))->toBe('طوارئ عامة')
            ->and(DB::table('report_types')->where('name', 'خطر صحي')->exists())->toBeFalse();
    })->group('D-25');
});

describe('system settings', function () {
    it('FR-036 seeds the three settings with their defaults and a description', function () {
        $this->seed(SystemSettingSeeder::class);

        expect(DB::table('system_settings')->orderBy('key')->pluck('value', 'key')->all())->toBe([
            'alert_max_radius_m' => '50000',
            'location_freshness_minutes' => '15',
            'sos_cancel_timeout_seconds' => '5',
        ])->and(DB::table('system_settings')->whereNull('description')->count())->toBe(0)
            ->and(DB::table('system_settings')->whereNotNull('updated_by')->count())->toBe(0);
    })->group('FR-036', 'FR-006');

    it('FR-036 a re-seed keeps a value an administrator changed', function () {
        $this->seed(SystemSettingSeeder::class);
        DB::table('system_settings')->where('key', 'sos_cancel_timeout_seconds')->update(['value' => '10']);

        $this->seed(SystemSettingSeeder::class);

        expect(DB::table('system_settings')->count())->toBe(3)
            ->and(DB::table('system_settings')->where('key', 'sos_cancel_timeout_seconds')->value('value'))->toBe('10');
    })->group('FR-036');
});

describe('demo seeder (dev only)', function () {
    beforeEach(function () {
        seedIdentity();
        config(['istigaba.demo_user_password' => 'demo-pass-123']);
    });

    it('S2 creates a dispatcher, one unit per type with a representative, and two citizens', function () {
        $this->seed(DemoSeeder::class);

        $units = DB::table('field_units')->orderBy('id')->get();
        expect($units->pluck('unit_type')->all())->toBe(S2_FIELD_UNIT_TYPES)
            ->and($units->whereNull('location')->count())->toBe(0);

        $byRole = DB::table('users')->join('roles', 'roles.id', '=', 'users.role_id')
            ->get(['roles.name as role', 'users.field_unit_id', 'users.is_active', 'users.password_hash']);
        $reps = $byRole->where('role', 'Field Unit Representative');
        expect($byRole->where('role', 'Dispatcher'))->toHaveCount(1)
            ->and($byRole->where('role', 'Citizen'))->toHaveCount(2)
            ->and($reps)->toHaveCount(4)
            ->and($reps->pluck('field_unit_id')->sort()->values()->all())->toBe($units->pluck('id')->sort()->values()->all())
            ->and($reps->where('is_active', false))->toHaveCount(1)
            ->and(Hash::check('demo-pass-123', (string) $byRole->first()->password_hash))->toBeTrue();
    })->group('S2', 'FR-021');

    it('S2 is idempotent', function () {
        $this->seed(DemoSeeder::class);
        $this->seed(DemoSeeder::class);

        expect(DB::table('users')->count())->toBe(7)->and(DB::table('field_units')->count())->toBe(4);
    })->group('S2');

    it('S2 refuses to run in production', function () {
        app()->detectEnvironment(fn () => 'production');

        expect(fn () => (new DemoSeeder)->run())->toThrow(RuntimeException::class);
        expect(DB::table('users')->count())->toBe(0);
    })->group('S2', 'H6');

    it('S2 skips without a DEMO_USER_PASSWORD of at least 8 characters', function (?string $password) {
        config(['istigaba.demo_user_password' => $password]);

        $this->seed(DemoSeeder::class);

        expect(DB::table('users')->count())->toBe(0)->and(DB::table('field_units')->count())->toBe(0);
    })->with([null, '', 'short'])->group('S2', 'D-06');

    it('S2 DatabaseSeeder runs the demo seeder only in the local environment', function (string $env, int $users) {
        config([
            'istigaba.first_admin.email' => 'admin@example.com',
            'istigaba.first_admin.password' => 'a-strong-password',
        ]);
        app()->detectEnvironment(fn () => $env);

        $this->seed(DatabaseSeeder::class);

        expect(DB::table('users')->count())->toBe($users)
            ->and(DB::table('report_types')->count())->toBe(13)
            ->and(DB::table('system_settings')->count())->toBe(3);
    })->with([
        'local' => ['local', 8],
        'testing' => ['testing', 1],
    ])->group('S2', 'FR-008', 'FR-036');
});
