<?php

namespace App\Modules\Chat\Http\Requests;

use App\Support\Http\ParsesJsonObjectBody;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

final class SendChatMessageRequest extends FormRequest
{
    use ParsesJsonObjectBody;

    /** @return array<string,list<string>> */
    public function rules(): array
    {
        return ['message' => ['bail', 'required', 'string', 'max:4000', 'not_regex:/\x00/']];
    }

    /** @return array<string|int,mixed> */
    public function validationData(): array
    {
        $body = $this->jsonObjectBody();
        if (is_string($body['message'] ?? null)) {
            // Match ECMAScript trim(), including BOM and non-breaking spaces.
            $body['message'] = preg_replace('/^[\p{Z}\x{FEFF}\x09-\x0D]+|[\p{Z}\x{FEFF}\x09-\x0D]+$/u', '', $body['message']);
        }

        return $body;
    }

    /** @return list<callable(Validator):void> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            if (array_diff_key($validator->getData(), ['message' => true]) !== []) {
                $validator->errors()->add('message', (string) trans('validation.unsupported_filter'));
            }
        }];
    }
}
