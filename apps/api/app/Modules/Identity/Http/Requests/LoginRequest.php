<?php

namespace App\Modules\Identity\Http\Requests;

use App\Modules\Identity\Enums\LoginApplication;
use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;

/** login (FR-002). */
final class LoginRequest extends FormRequest
{
    use RejectsUnknownFields;

    /** @return array<string, list<string|Enum>> */
    public function rules(): array
    {
        return [
            'email' => ['required', 'string', 'email:rfc', 'max:255'],
            'password' => ['required', 'string'],
            'application' => ['sometimes', 'required', 'string', Rule::enum(LoginApplication::class)],
        ];
    }
}
