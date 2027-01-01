<?php

namespace App\Modules\Identity\Http\Requests;

use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;

final class DecideIdentityRequest extends FormRequest
{
    use RejectsUnknownFields;

    /** @return array<string,list<string>> */
    public function rules(): array
    {
        return ['revision' => ['required', 'integer', 'min:1', 'max:2147483646'], 'decision' => ['required', 'string', 'in:approved,rejected']];
    }
}
