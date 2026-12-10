<?php

namespace App\Support\Priority;

use App\Modules\Reporting\Enums\SeededReportType;

/**
 * FR-022 advisory score (S3 G-02, S6-D3): severity base (100/200/300/400) plus a per-type offset from
 * `config/priority.php`, keyed by `report_types.id`. The SOS type uses its own row (S5 Q1). Returns null
 * (unclassified) for a missing severity or a type without a row: an unmapped type never borrows a score.
 */
final class PriorityMatrix
{
    public static function score(int $typeId, string $typeName, ?string $severity): ?string
    {
        if ($severity === null) {
            return null;
        }
        if ($typeName === SeededReportType::Sos->value) {
            return SeededReportType::Sos->priorityScore($severity);
        }
        /** @var array<int|string, int> $offsets */
        $offsets = config('priority.type_offsets', []);
        /** @var array<string, int> $bases */
        $bases = config('priority.severity_bases', []);
        $offset = $offsets[$typeId] ?? $offsets[(string) $typeId] ?? null;
        if ($offset === null || ! isset($bases[$severity])) {
            return null;
        }

        return number_format($bases[$severity] + (int) $offset, 2, '.', '');
    }
}
