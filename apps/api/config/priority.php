<?php

/*
| FR-022 advisory queue score (S3 G-02, approved 12 × 4 table; S6-D3). score = severity base + type offset.
| Offsets are keyed by `report_types.id` of the target database: this is the reviewed per-deployment mapping
| G-02 requires. The default keys are the seeded order of ReportTypeSeeder::MANUAL_TYPES (ids 1–12 in a fresh
| database). Override with PRIORITY_TYPE_OFFSETS='{"1":85,...}' when a deployment's ids differ. A type without
| an entry is unclassified (score null). The SOS type has its own row by seeded name (S5 Q1, offset 95).
*/

$offsets = json_decode((string) env('PRIORITY_TYPE_OFFSETS', ''), true);

return [
    'severity_bases' => ['low' => 100, 'medium' => 200, 'high' => 300, 'critical' => 400],

    'type_offsets' => is_array($offsets) ? $offsets : [
        1 => 85,  // حريق
        2 => 90,  // تسرب غاز
        3 => 90,  // انهيار
        4 => 75,  // فيضان
        5 => 70,  // حادث مروري
        6 => 20,  // سرقة
        7 => 30,  // نشاط مشبوه
        8 => 50,  // تحرش
        9 => 40,  // ابتزاز
        10 => 60, // مفقود
        11 => 85, // حالة صحية طارئة
        12 => 55, // خطر صحي
    ],
];
