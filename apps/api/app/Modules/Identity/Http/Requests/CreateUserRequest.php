<?php

namespace App\Modules\Identity\Http\Requests;

use App\Modules\Identity\DTOs\CreateUserData;
use App\Support\Http\PasswordRules;
use App\Support\Http\PhoneRule;
use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;

/** createUser (FR-034). The role/unit pairing is checked by CreateUserAction (it needs the role name). */
final class CreateUserRequest extends FormRequest
{
    use RejectsUnknownFields;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'role_id' => ['required', 'integer', 'exists:roles,id'],
            'field_unit_id' => ['sometimes', 'nullable', 'integer', 'exists:field_units,id'],
            'full_name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'string', 'email:rfc', 'max:255'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:30', 'regex:'.PhoneRule::E164],
            'password' => PasswordRules::new(),
        ];
    }

    public function toData(): CreateUserData
    {
        return new CreateUserData(
            roleId: $this->integer('role_id'),
            fieldUnitId: $this->input('field_unit_id') === null ? null : $this->integer('field_unit_id'),
            fullName: (string) $this->string('full_name'),
            email: (string) $this->string('email'),
            phone: $this->input('phone') === null ? null : (string) $this->string('phone'),
            password: (string) $this->input('password'),
        );
    }
}
