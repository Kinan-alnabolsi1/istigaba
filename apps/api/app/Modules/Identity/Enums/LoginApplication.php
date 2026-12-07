<?php

namespace App\Modules\Identity\Enums;

use App\Modules\Identity\Models\Role;

enum LoginApplication: string
{
    case WebAdmin = 'web-admin';
    case WebOps = 'web-ops';
    case MobileCitizen = 'mobile-citizen';
    case MobileField = 'mobile-field';

    public function requiredRole(): string
    {
        return match ($this) {
            self::WebAdmin => Role::SYSTEM_ADMINISTRATOR,
            self::WebOps => Role::DISPATCHER,
            self::MobileCitizen => Role::CITIZEN,
            self::MobileField => Role::FIELD_UNIT_REPRESENTATIVE,
        };
    }
}
