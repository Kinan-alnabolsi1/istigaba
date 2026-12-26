<?php

namespace App\Modules\Notifications\Http\Requests;

use App\Support\Http\FailsAsMalformedQuery;
use App\Support\Http\RawQuery;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;

final class AlertPageRequest extends FormRequest
{
    use FailsAsMalformedQuery;

    /** @return array<string,list<string>> */
    public function rules(): array
    {
        return ['page' => ['sometimes', 'integer', 'min:1', 'max:'.intdiv(PHP_INT_MAX, 100)], 'per_page' => ['sometimes', 'integer', 'between:1,100']];
    }

    /** @return array<string,string|list<string>> */
    public function validationData(): array
    {
        try {
            return RawQuery::parse($this, ['page', 'per_page']);
        } catch (ValidationException) {
            throw new BadRequestHttpException;
        }
    }
}
