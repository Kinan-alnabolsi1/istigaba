<?php

namespace App\Modules\Chat\Http\Requests;

use App\Modules\Chat\DTOs\ChatFilterData;
use App\Support\Http\FailsAsMalformedQuery;
use App\Support\Http\RawQuery;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;

final class ListChatMessagesRequest extends FormRequest
{
    use FailsAsMalformedQuery;

    /** @return array<string,list<string>> */
    public function rules(): array
    {
        return ['page' => ['sometimes', 'integer', 'min:1', 'max:'.intdiv(PHP_INT_MAX, 100)], 'per_page' => ['sometimes', 'integer', 'between:1,100'], 'after_id' => ['sometimes', 'integer']];
    }

    /** @return array<string,string|list<string>> */
    public function validationData(): array
    {
        try {
            return RawQuery::parse($this, ['page', 'per_page', 'after_id']);
        } catch (ValidationException) {
            throw new BadRequestHttpException;
        }
    }

    public function filters(): ChatFilterData
    {
        $data = $this->validated();

        return new ChatFilterData((int) ($data['page'] ?? 1), (int) ($data['per_page'] ?? 25), isset($data['after_id']) ? (int) $data['after_id'] : null);
    }
}
