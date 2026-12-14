<?php

namespace App\Modules\AiDrafts\Http\Requests;

use App\Support\Http\ParsesJsonObjectBody;
use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;

/** confirmAiDraft (FR-017). `{}`, an empty body, or `{location}` (the device location, LOC-1); G9. */
final class ConfirmAiDraftRequest extends FormRequest
{
    use ParsesJsonObjectBody;
    use RejectsUnknownFields;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'location' => ['sometimes', 'array:latitude,longitude', 'required_array_keys:latitude,longitude'],
            'location.latitude' => ['sometimes', 'bail', 'required', 'numeric:strict', 'between:-90,90'],
            'location.longitude' => ['sometimes', 'bail', 'required', 'numeric:strict', 'between:-180,180'],
        ];
    }

    /** @return array<string|int, mixed> */
    public function validationData(): array
    {
        return $this->jsonObjectBody();
    }

    /** @return array{latitude: float, longitude: float}|null */
    public function location(): ?array
    {
        /** @var array{latitude?: int|float, longitude?: int|float}|null $location */
        $location = $this->validated('location');

        return $location === null || ! isset($location['latitude'], $location['longitude']) ? null : [
            'latitude' => (float) $location['latitude'],
            'longitude' => (float) $location['longitude'],
        ];
    }
}
