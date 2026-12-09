<?php

namespace App\Modules\Reporting\Http\Requests;

use App\Modules\Reporting\Exceptions\AnonymousSosNotAllowed;
use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use JsonException;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;

/**
 * `createSosReport` (FR-006). Checks in order: the body is a JSON object (400), the `Idempotency-Key`
 * header is a UUID (400, S5 Q2), the body has no `is_anonymous` (422 `anonymous_sos_not_allowed`,
 * FR-009), then the field rules. The client never chooses the type, severity or anonymity.
 */
final class CreateSosReportRequest extends FormRequest
{
    use RejectsUnknownFields;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'location' => ['sometimes', 'nullable', 'array:latitude,longitude', 'required_array_keys:latitude,longitude'],
            'location.latitude' => ['sometimes', 'bail', 'required', 'numeric:strict', 'between:-90,90'],
            'location.longitude' => ['sometimes', 'bail', 'required', 'numeric:strict', 'between:-180,180'],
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

        if (! Str::isUuid((string) $this->header('Idempotency-Key'))) {
            throw new BadRequestHttpException;
        }

        if (array_key_exists('is_anonymous', $data)) {
            throw new AnonymousSosNotAllowed;
        }

        return $data;
    }

    public function idempotencyKey(): string
    {
        return (string) $this->header('Idempotency-Key');
    }

    /** @return array{latitude: float, longitude: float}|null */
    public function location(): ?array
    {
        /** @var array{location?: array{latitude: int|float, longitude: int|float}|null} $data */
        $data = $this->validated();
        $location = $data['location'] ?? null;

        return $location === null ? null : [
            'latitude' => (float) $location['latitude'],
            'longitude' => (float) $location['longitude'],
        ];
    }
}
