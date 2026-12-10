<?php

namespace App\Modules\Operations\Http\Requests;

use App\Modules\Operations\DTOs\ReportChangesData;
use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;

/**
 * `updateOperationsReport` body (FR-024, contract `UpdateReportRequest`): strict keys, at least one field.
 * Identity and lifecycle fields have no rule, so they are 422 `unknown_field`. Text is trimmed by the global
 * middleware; an empty text arrives as null and clears the field (S6-D12). A JSON list body is 400.
 */
final class UpdateOperationsReportRequest extends FormRequest
{
    use RejectsUnknownFields;

    public const MAX_DESCRIPTION = 4000;

    protected function requiresAtLeastOneField(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $body = trim($this->getContent());
        if ($body !== '' && $body !== '[]' && ! str_starts_with($body, '{')) {
            throw new BadRequestHttpException;
        }
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'report_type_id' => ['sometimes', 'bail', 'required', 'integer:strict', 'between:1,2147483647'],
            'severity' => ['sometimes', 'required', 'string', 'in:low,medium,high,critical'],
            'description' => ['sometimes', 'nullable', 'string', 'max:'.self::MAX_DESCRIPTION, 'not_regex:/\x00/'],
            'location' => ['sometimes', 'required', 'array:latitude,longitude', 'required_array_keys:latitude,longitude'],
            'location.latitude' => ['sometimes', 'bail', 'required', 'numeric:strict', 'between:-90,90'],
            'location.longitude' => ['sometimes', 'bail', 'required', 'numeric:strict', 'between:-180,180'],
            'location_text' => ['sometimes', 'nullable', 'string', 'max:255', 'not_regex:/\x00/'],
            'administrative_area' => ['sometimes', 'nullable', 'string', 'max:100', 'not_regex:/\x00/'],
        ];
    }

    public function changes(): ReportChangesData
    {
        /** @var array<string, mixed> $data */
        $data = $this->validated();
        $fields = [];
        if (array_key_exists('report_type_id', $data)) {
            $fields['report_type_id'] = (int) $data['report_type_id'];
        }
        if (array_key_exists('severity', $data)) {
            $fields['severity'] = (string) $data['severity'];
        }
        foreach (['description', 'location_text', 'administrative_area'] as $text) {
            if (array_key_exists($text, $data)) {
                $fields[$text] = $data[$text] === null ? null : (string) $data[$text];
            }
        }
        if (array_key_exists('location', $data)) {
            /** @var array{latitude: int|float, longitude: int|float} $location */
            $location = $data['location'];
            $fields['location'] = ['latitude' => (float) $location['latitude'], 'longitude' => (float) $location['longitude']];
        }

        /** @var array{report_type_id?: int, severity?: string, description?: string|null, location?: array{latitude: float, longitude: float}, location_text?: string|null, administrative_area?: string|null} $fields */
        return new ReportChangesData($fields);
    }
}
