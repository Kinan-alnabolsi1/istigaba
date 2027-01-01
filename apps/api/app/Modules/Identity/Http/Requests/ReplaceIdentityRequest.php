<?php

namespace App\Modules\Identity\Http\Requests;

use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;

final class ReplaceIdentityRequest extends FormRequest
{
    use RejectsUnknownFields;

    /** @return array<string,list<string>> */
    public function rules(): array
    {
        return ['revision' => ['required', 'integer', 'min:1', 'max:2147483646'], 'id_front' => ['required', 'string', 'max:5592408'], 'id_back' => ['required', 'string', 'max:5592408']];
    }
}
