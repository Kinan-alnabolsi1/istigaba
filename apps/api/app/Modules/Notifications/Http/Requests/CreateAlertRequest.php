<?php

namespace App\Modules\Notifications\Http\Requests;

use App\Modules\Notifications\DTOs\CreateAlertData;
use App\Support\Http\ParsesJsonObjectBody;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

final class CreateAlertRequest extends FormRequest
{
    use ParsesJsonObjectBody;

    /** @return array<string,list<string>> */
    public function rules(): array
    {
        return ['title' => ['required', 'string', 'max:150', 'not_regex:/\x00/'], 'hazard_description' => ['required', 'string', 'not_regex:/\x00/'],
            'center' => ['required', 'array:latitude,longitude'], 'center.latitude' => ['required', 'numeric:strict', 'between:-90,90'],
            'center.longitude' => ['required', 'numeric:strict', 'between:-180,180'], 'radius_m' => ['required', 'integer:strict', 'between:1,50000']];
    }

    /** @return array<string|int,mixed> */
    public function validationData(): array
    {
        $body = $this->jsonObjectBody();
        foreach (['title', 'hazard_description'] as $key) {
            if (is_string($body[$key] ?? null)) {
                $body[$key] = preg_replace('/^[\p{Z}\x{FEFF}\x09-\x0D]+|[\p{Z}\x{FEFF}\x09-\x0D]+$/u', '', $body[$key]);
            }
        }

        return $body;
    }

    /** @return list<callable(Validator):void> */
    public function after(): array
    {
        return [function (Validator $v): void {
            if (array_diff_key($v->getData(), array_flip(['title', 'hazard_description', 'center', 'radius_m'])) !== []) {
                $v->errors()->add('body', (string) trans('validation.unsupported_filter'));
            }
        }];
    }

    public function alertData(): CreateAlertData
    {
        $d = $this->validated();

        return new CreateAlertData($d['title'], $d['hazard_description'], $d['center']['latitude'], $d['center']['longitude'], $d['radius_m']);
    }
}
