<?php

namespace App\Modules\Identity\Http\Requests;

use App\Modules\Identity\DTOs\UpdateUserData;
use App\Support\Http\PhoneRule;
use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;

/** updateUser (FR-034). `minProperties: 1`; no password or activation field (D-07, deactivate endpoint). */
final class UpdateUserRequest extends FormRequest
{
    use RejectsUnknownFields;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'role_id' => ['sometimes', 'required', 'integer', 'exists:roles,id'],
            'field_unit_id' => ['sometimes', 'nullable', 'integer', 'exists:field_units,id'],
            'full_name' => ['sometimes', 'required', 'string', 'max:150'],
            'email' => ['sometimes', 'required', 'string', 'email:rfc', 'max:255'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:30', 'regex:'.PhoneRule::E164],
        ];
    }

    protected function requiresAtLeastOneField(): bool
    {
        return true;
    }

    public function toData(): UpdateUserData
    {
        /** @var array{role_id?: int|string, field_unit_id?: int|string|null, full_name?: string, email?: string, phone?: string|null} $safe */
        $safe = $this->safe()->only(['role_id', 'field_unit_id', 'full_name', 'email', 'phone']);
        $changes = $safe;
        if (array_key_exists('role_id', $safe)) {
            $changes['role_id'] = (int) $safe['role_id'];
        }
        if (array_key_exists('field_unit_id', $safe)) {
            $changes['field_unit_id'] = $safe['field_unit_id'] === null ? null : (int) $safe['field_unit_id'];
        }

        /** @var array{role_id?: int, field_unit_id?: int|null, full_name?: string, email?: string, phone?: string|null} $changes */
        return new UpdateUserData($changes);
    }
}
