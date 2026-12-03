<?php

namespace App\Modules\Settings\Actions;

use App\Modules\Audit\Actions\RecordAuditEntryAction;
use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\Enums\AuditAction;
use App\Modules\Settings\DTOs\SettingData;
use App\Modules\Settings\Models\SystemSetting;
use App\Modules\Settings\Queries\SettingQuery;
use Illuminate\Support\Facades\DB;

/**
 * updateSetting (FR-036): a seeded key's value (validated per key by the request); unknown keys are 404
 * and never created. Sets `updated_by` / `updated_at`; audited as `setting.update` with old and new value.
 */
final class UpdateSettingAction
{
    public function __construct(
        private readonly SettingQuery $settings,
        private readonly RecordAuditEntryAction $audit,
    ) {}

    public function handle(string $key, string $value, string $actorId, ?string $ip): SettingData
    {
        DB::transaction(function () use ($key, $value, $actorId, $ip): void {
            $setting = SystemSetting::query()->whereKey($key)->lockForUpdate()->firstOrFail();
            $old = $setting->value;

            $setting->forceFill(['value' => $value, 'updated_by' => $actorId, 'updated_at' => now()])->save();

            $this->audit->handle(new AuditEntryData(
                action: AuditAction::SettingUpdate,
                entityType: 'system_setting',
                entityId: $key,
                actorId: $actorId,
                oldValue: ['value' => $old],
                newValue: ['value' => $value],
                ipAddress: $ip,
            ));
        });

        return $this->settings->find($key) ?? throw new \LogicException('Updated setting not found.');
    }
}
