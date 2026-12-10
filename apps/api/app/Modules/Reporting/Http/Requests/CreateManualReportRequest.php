<?php

namespace App\Modules\Reporting\Http\Requests;

use App\Modules\Reporting\DTOs\ManualReportData;
use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\Validator;
use JsonException;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;

/**
 * `createManualReport` (FR-007). JSON has no attachments. Multipart (S3 Q1) sends `is_anonymous`
 * as "1"/"0", `location[latitude]`/`location[longitude]` and one `attachments[]` part per file.
 */
final class CreateManualReportRequest extends FormRequest
{
    use RejectsUnknownFields {
        after as private checkUnknownFields;
    }

    public const MAX_ATTACHMENTS = 5;

    /** S6-D2 (S5 Q5): characters after trimming, the same bound as the operator edit. */
    public const MAX_DESCRIPTION = 4000;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        $rules = [
            'report_type_id' => ['bail', 'required', 'integer:strict', 'between:-2147483648,2147483647'],
            'description' => ['required', 'string', 'max:'.self::MAX_DESCRIPTION, 'not_regex:/\x00/'],
            'is_anonymous' => ['sometimes', 'required', 'boolean:strict'],
            'location' => ['sometimes', 'array:latitude,longitude', 'required_array_keys:latitude,longitude'],
            'location.latitude' => ['sometimes', 'bail', 'required', 'numeric:strict', 'between:-90,90'],
            'location.longitude' => ['sometimes', 'bail', 'required', 'numeric:strict', 'between:-180,180'],
            'location_text' => ['sometimes', 'string', 'max:255', 'not_regex:/\x00/'],
        ];
        if ($this->isMultipart()) {
            $rules['attachments'] = ['sometimes', 'array', 'list', 'max:'.self::MAX_ATTACHMENTS];
            $rules['attachments.*'] = ['file'];
        }

        return $rules;
    }

    /** @return array<string|int, mixed> */
    public function validationData(): array
    {
        if ($this->isMultipart()) {
            return $this->multipartData();
        }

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
        // The JSON body bypasses the global TrimStrings middleware (multipart fields are already trimmed).
        if (is_string($data['description'] ?? null)) {
            $data['description'] = trim($data['description']);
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
        /** @var array{report_type_id: int, description: string, is_anonymous?: bool, location?: array{latitude: int|float, longitude: int|float}, location_text?: string, attachments?: list<UploadedFile>} $data */
        $data = $this->validated();
        $location = isset($data['location']) ? [
            'latitude' => (float) $data['location']['latitude'],
            'longitude' => (float) $data['location']['longitude'],
        ] : null;

        return new ManualReportData(
            $data['report_type_id'],
            $data['description'],
            $data['is_anonymous'] ?? false,
            $location,
            $data['location_text'] ?? null,
            $data['attachments'] ?? [],
        );
    }

    private function isMultipart(): bool
    {
        return str_starts_with(strtolower(trim((string) $this->headers->get('Content-Type'))), 'multipart/form-data');
    }

    /**
     * Form fields are strings on the wire. Convert only exact encodings; anything else keeps its
     * string form and fails the strict rules with a field-level 422.
     *
     * @return array<string|int, mixed>
     */
    private function multipartData(): array
    {
        /** @var array<string|int, mixed> $data */
        $data = $this->request->all();

        $typeId = $data['report_type_id'] ?? null;
        if (is_string($typeId) && preg_match('/^-?\d{1,10}$/D', $typeId) === 1) {
            $data['report_type_id'] = (int) $typeId;
        }
        if (array_key_exists('is_anonymous', $data)) {
            $data['is_anonymous'] = match ($data['is_anonymous']) {
                '1' => true,
                '0' => false,
                default => $data['is_anonymous'],
            };
        }
        if (isset($data['location']) && is_array($data['location'])) {
            foreach (['latitude', 'longitude'] as $axis) {
                $value = $data['location'][$axis] ?? null;
                if (is_string($value) && is_numeric($value)) {
                    $data['location'][$axis] = (float) $value;
                }
            }
        }

        // allFiles() converts PHP's raw Symfony uploads into Illuminate UploadedFile objects.
        return [...$data, ...$this->allFiles()];
    }
}
