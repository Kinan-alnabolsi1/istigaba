<?php

namespace App\Modules\AiDrafts\Http\Requests;

use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\UploadedFile;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;

/**
 * createAiDraftFromAudio (FR-014). Multipart with `audio` and optional `is_anonymous`, nothing else.
 * G7: `is_anonymous` accepts true/false/1/0 and "true"/"false". The D-24 media checks run in the action.
 */
final class CreateAiAudioDraftRequest extends FormRequest
{
    use RejectsUnknownFields;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'audio' => ['required', 'file'],
            'is_anonymous' => ['sometimes', 'required', 'boolean:strict'],
        ];
    }

    /** @return array<string|int, mixed> */
    public function validationData(): array
    {
        if (! str_starts_with(strtolower((string) $this->headers->get('Content-Type')), 'multipart/form-data')) {
            throw new BadRequestHttpException;
        }
        $data = $this->all();
        if (array_key_exists('is_anonymous', $data)) {
            $data['is_anonymous'] = match ($data['is_anonymous']) {
                'true', '1', 1, true => true,
                'false', '0', 0, false => false,
                default => $data['is_anonymous'],
            };
        }

        return $data;
    }

    public function audio(): UploadedFile
    {
        $file = $this->file('audio');

        return $file instanceof UploadedFile ? $file : throw new BadRequestHttpException;
    }

    public function isAnonymous(): bool
    {
        return (bool) $this->validated('is_anonymous', false);
    }
}
