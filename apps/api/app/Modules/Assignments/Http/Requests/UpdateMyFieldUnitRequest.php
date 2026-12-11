<?php

namespace App\Modules\Assignments\Http\Requests;

use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;

/** `updateMyFieldUnit` body (contract `UpdateFieldUnitRequest`, strict, `minProperties: 1`). */
final class UpdateMyFieldUnitRequest extends FormRequest
{
    use RejectsUnknownFields;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'availability' => ['sometimes', 'string', 'in:available,busy,offline'],
            'location' => ['sometimes', 'array'],
            'location.latitude' => ['required_with:location', 'numeric', 'between:-90,90'],
            'location.longitude' => ['required_with:location', 'numeric', 'between:-180,180'],
        ];
    }

    protected function requiresAtLeastOneField(): bool
    {
        return true;
    }

    public function availability(): ?string
    {
        $value = $this->validated('availability');

        return is_string($value) ? $value : null;
    }

    /** @return array{latitude: float, longitude: float}|null */
    public function location(): ?array
    {
        if (! $this->has('location')) {
            return null;
        }

        return ['latitude' => (float) $this->input('location.latitude'), 'longitude' => (float) $this->input('location.longitude')];
    }
}
