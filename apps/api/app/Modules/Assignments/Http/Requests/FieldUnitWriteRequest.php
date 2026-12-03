<?php

namespace App\Modules\Assignments\Http\Requests;

use App\Support\Http\RejectsUnknownFields;
use App\Support\Text\Normalize;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Shared by createFieldUnit / updateFieldUnit (D-37): `name` and `unit_type` are stored trimmed with
 * whitespace collapsed, and their maxLength applies after that. `location` is a GeoPoint (no extra keys,
 * not null).
 */
abstract class FieldUnitWriteRequest extends FormRequest
{
    use RejectsUnknownFields;

    /** @return array<string, list<string>> */
    abstract public function rules(): array;

    /** @return array<string, list<string>> */
    protected function locationRules(): array
    {
        return [
            'availability' => ['sometimes', 'string', 'in:available,busy,offline'],
            'location' => ['sometimes', 'array'],
            'location.latitude' => ['required_with:location', 'numeric', 'between:-90,90'],
            'location.longitude' => ['required_with:location', 'numeric', 'between:-180,180'],
        ];
    }

    protected function prepareForValidation(): void
    {
        $normalized = [];
        foreach (['name', 'unit_type'] as $field) {
            $value = $this->input($field);
            if (is_string($value)) {
                $normalized[$field] = Normalize::singleLine($value);
            }
        }
        $this->merge($normalized);
    }

    /** @return array{name?: string, unit_type?: string, availability?: string} */
    public function changes(): array
    {
        /** @var array{name?: string, unit_type?: string, availability?: string} */
        return $this->safe()->only(['name', 'unit_type', 'availability']);
    }

    /** @return array{latitude: float, longitude: float}|null */
    public function location(): ?array
    {
        if (! $this->has('location')) {
            return null;
        }

        return [
            'latitude' => (float) $this->input('location.latitude'),
            'longitude' => (float) $this->input('location.longitude'),
        ];
    }
}
