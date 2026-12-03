<?php

namespace App\Modules\Settings\Actions;

use App\Modules\Settings\DTOs\SettingData;
use App\Modules\Settings\Queries\SettingQuery;

/** listSettings (FR-036): every seeded setting, by key. */
final class ListSettingsAction
{
    public function __construct(private readonly SettingQuery $settings) {}

    /** @return list<SettingData> */
    public function handle(): array
    {
        return $this->settings->all();
    }
}
