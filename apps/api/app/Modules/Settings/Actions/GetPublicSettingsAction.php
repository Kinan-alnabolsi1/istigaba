<?php

namespace App\Modules\Settings\Actions;

use App\Modules\Settings\Enums\SettingKey;
use App\Modules\Settings\Queries\SettingQuery;

/**
 * getPublicSettings (FR-006, FR-036, D-12): only the whitelisted keys, as integers. A missing row falls back
 * to the seed value, so the citizen app always gets a countdown.
 */
final class GetPublicSettingsAction
{
    public function __construct(private readonly SettingQuery $settings) {}

    /** @return array<string, int> */
    public function handle(): array
    {
        $values = $this->settings->values();
        $public = [];
        foreach (SettingKey::cases() as $key) {
            if ($key->isPublic()) {
                $public[$key->value] = (int) ($values[$key->value] ?? $key->default());
            }
        }

        return $public;
    }
}
