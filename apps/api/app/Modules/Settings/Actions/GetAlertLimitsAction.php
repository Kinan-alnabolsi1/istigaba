<?php

namespace App\Modules\Settings\Actions;

use App\Modules\Settings\Enums\SettingKey;
use App\Modules\Settings\Queries\SettingQuery;

final readonly class GetAlertLimitsAction
{
    public function __construct(private SettingQuery $query) {}

    /** @return array{radius:int,minutes:int} */
    public function handle(): array
    {
        $values = $this->query->values();
        $read = static function (SettingKey $key) use ($values): int {
            $value = (int) ($values[$key->value] ?? $key->default());

            return min($key->max(), max($key->min(), $value));
        };

        return ['radius' => $read(SettingKey::AlertMaxRadiusM), 'minutes' => $read(SettingKey::LocationFreshnessMinutes)];
    }
}
