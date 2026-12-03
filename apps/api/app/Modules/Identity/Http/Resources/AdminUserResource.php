<?php

namespace App\Modules\Identity\Http\Resources;

use App\Modules\Identity\DTOs\AdminUserData;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Contract `UserAdmin` (FR-034), System Administrator only. Excludes the password hash, token data and
 * the precise last known location; adding a field needs a privacy review (H1).
 *
 * @property AdminUserData $resource
 */
final class AdminUserResource extends JsonResource
{
    public function __construct(AdminUserData $resource)
    {
        parent::__construct($resource);
    }

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $user = $this->resource;

        return [
            'id' => $user->id,
            'role' => ['id' => $user->roleId, 'name' => $user->roleName],
            'field_unit' => $user->fieldUnit,
            'full_name' => $user->fullName,
            'email' => $user->email,
            'phone' => $user->phone,
            'is_active' => $user->isActive,
            'location_consent' => $user->locationConsent,
            'created_at' => $user->createdAt->utc()->format('Y-m-d\TH:i:s\Z'),
            'updated_at' => $user->updatedAt?->utc()->format('Y-m-d\TH:i:s\Z'),
        ];
    }
}
