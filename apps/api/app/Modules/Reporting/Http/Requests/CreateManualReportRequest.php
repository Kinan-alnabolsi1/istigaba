<?php

namespace App\Modules\Reporting\Http\Requests;

use App\Modules\Reporting\DTOs\ManualReportData;
use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;
use JsonException;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;

final class CreateManualReportRequest extends FormRequest
{
    use RejectsUnknownFields {
        after as private checkUnknownFields;
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'report_type_id' => ['bail', 'required', 'integer:strict', 'between:-2147483648,2147483647'],
            'description' => ['required', 'string', 'not_regex:/\x00/'],
            'is_anonymous' => ['sometimes', 'required', 'boolean:strict'],
            'location' => ['sometimes', 'array:latitude,longitude', 'required_array_keys:latitude,longitude'],
            'location.latitude' => ['sometimes', 'bail', 'required', 'numeric:strict', 'between:-90,90'],
            'location.longitude' => ['sometimes', 'bail', 'required', 'numeric:strict', 'between:-180,180'],
            'location_text' => ['sometimes', 'string', 'max:255', 'not_regex:/\x00/'],
        ];
    }

    /** @return array<string|int, mixed> */
    public function validationData(): array
    {
        $body = $this->getContent();
        if (! $this->isJson() || ! str_starts_with(ltrim($body), '{')) {
            throw new BadRequestHttpException;
        }

        try {
            /** @var array<string|int, mixed> $data */
            $data = json_decode($body, true, flags: JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw new BadRequestHttpException;
        }

        $typeId = $data['report_type_id'] ?? null;
        if (is_float($typeId) && $typeId >= -2147483648 && $typeId <= 2147483647 && floor($typeId) === $typeId) {
            $data['report_type_id'] = (int) $typeId;
        }

        return $data;
    }

    /** @return array<int, callable(Validator): void> */
    public function after(): array
    {
        return [...$this->checkUnknownFields(), static function (Validator $validator): void {
            // The shared check skips numbered list items. Here the root is an object with a fixed set of keys.
            foreach (array_keys($validator->getData()) as $key) {
                if (is_int($key)) {
                    $validator->errors()->add('body', (string) trans('validation.unknown_field', ['attribute' => $key]));
                }
            }
        }];
    }

    public function reportData(): ManualReportData
    {
        /** @var array{report_type_id: int, description: string, is_anonymous?: bool, location?: array{latitude: int|float, longitude: int|float}, location_text?: string} $data */
        $data = $this->validated();
        $location = isset($data['location']) ? [
            'latitude' => (float) $data['location']['latitude'],
            'longitude' => (float) $data['location']['longitude'],
        ] : null;

        return new ManualReportData($data['report_type_id'], $data['description'], $data['is_anonymous'] ?? false, $location, $data['location_text'] ?? null);
    }
}
