<?php

namespace App\Modules\Settings\Enums;

/**
 * The seeded system settings (FR-036, docs/seed-proposal.md). Keys cannot be created over the API: an
 * unknown key is 404. Values are stored as text; each key is a canonical integer string in its range
 * (owner, S2 Q10). Only `isPublic()` keys reach getPublicSettings (D-12).
 */
enum SettingKey: string
{
    case SosCancelTimeoutSeconds = 'sos_cancel_timeout_seconds';
    case LocationFreshnessMinutes = 'location_freshness_minutes';
    case AlertMaxRadiusM = 'alert_max_radius_m';

    public function min(): int
    {
        return match ($this) {
            self::SosCancelTimeoutSeconds => 3,
            self::LocationFreshnessMinutes => 1,
            self::AlertMaxRadiusM => 100,
        };
    }

    /** `alert_max_radius_m` never exceeds 50 000 (root CLAUDE.md: radius_m ≤ 50000). */
    public function max(): int
    {
        return match ($this) {
            self::SosCancelTimeoutSeconds => 30,
            self::LocationFreshnessMinutes => 1440,
            self::AlertMaxRadiusM => 50000,
        };
    }

    /** Seed value (docs/seed-proposal.md; FR-006 states 5 s for the SOS countdown). */
    public function default(): string
    {
        return match ($this) {
            self::SosCancelTimeoutSeconds => '5',
            self::LocationFreshnessMinutes => '15',
            self::AlertMaxRadiusM => '50000',
        };
    }

    /** Technical note stored in `system_settings.description`; the UI shows i18n text by key instead. */
    public function description(): string
    {
        return match ($this) {
            self::SosCancelTimeoutSeconds => 'SOS cancellation countdown shown by the citizen app, in seconds (FR-006).',
            self::LocationFreshnessMinutes => 'Maximum age of a last known location for geographic alert eligibility, in minutes.',
            self::AlertMaxRadiusM => 'Maximum geographic alert radius, in metres (hard limit 50000).',
        };
    }

    public function isPublic(): bool
    {
        return $this === self::SosCancelTimeoutSeconds;
    }
}
