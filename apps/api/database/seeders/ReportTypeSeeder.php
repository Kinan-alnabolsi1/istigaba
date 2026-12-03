<?php

namespace Database\Seeders;

use App\Modules\Reporting\Enums\SeededReportType;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Production seeder for `report_types` (FR-008, docs/seed-proposal.md, S2 Q1). Arabic strings exactly as in
 * FR-008.
 *
 * Idempotent without undoing admin edits (FR-036): the 12 manual types are inserted only into an empty
 * table, so a type an administrator renamed is never recreated; the SOS type (D-25) is re-created only if
 * no row carries its name, and an existing row is never changed.
 */
final class ReportTypeSeeder extends Seeder
{
    /** @var list<array{0: string, 1: string, 2: string}> category, name, responsible authority */
    public const MANUAL_TYPES = [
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
    ];

    public function run(): void
    {
        DB::transaction(function (): void {
            if (! DB::table('report_types')->exists()) {
                DB::table('report_types')->insert(array_map(
                    fn (array $t) => ['category' => $t[0], 'name' => $t[1], 'responsible_authority' => $t[2]],
                    self::MANUAL_TYPES,
                ));
            }

            $sos = SeededReportType::Sos;
            if (! DB::table('report_types')->where('name', $sos->value)->exists()) {
                DB::table('report_types')->insert([
                    'category' => $sos->category(), 'name' => $sos->value, 'responsible_authority' => $sos->authority(),
                ]);
            }
        });
    }
}
