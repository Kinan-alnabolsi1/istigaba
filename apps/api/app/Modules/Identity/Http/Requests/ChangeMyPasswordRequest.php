<?php

namespace App\Modules\Identity\Http\Requests;

use App\Support\Http\PasswordRules;
use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;

/** changeMyPassword (D-38, D-06). `current_password` has no maximum, like login: a wrong one is a 422. */
final class ChangeMyPasswordRequest extends FormRequest
{
    use RejectsUnknownFields;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'current_password' => ['required', 'string'],
            'new_password' => PasswordRules::new(),
        ];
    }
}
