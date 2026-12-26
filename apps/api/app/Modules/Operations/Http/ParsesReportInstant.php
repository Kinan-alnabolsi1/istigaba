<?php

namespace App\Modules\Operations\Http;

use Carbon\CarbonImmutable;

trait ParsesReportInstant
{
    private const RFC3339 = '/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/D';

    private static function instant(string $value): ?CarbonImmutable
    {
        if (preg_match(self::RFC3339, $value, $m) !== 1
            || ! checkdate((int) $m[2], (int) $m[3], (int) $m[1])
            || (int) $m[4] > 23 || (int) $m[5] > 59 || (int) $m[6] > 59) {
            return null;
        }
        if ($m[8] !== 'Z' && ((int) substr($m[8], 1, 2) > 23 || (int) substr($m[8], 4, 2) > 59)) {
            return null;
        }

        return CarbonImmutable::parse($value)->utc();
    }
}
