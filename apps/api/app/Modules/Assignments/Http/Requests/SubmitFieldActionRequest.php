<?php

namespace App\Modules\Assignments\Http\Requests;

use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\UploadedFile;

/**
 * `submitFieldAction` multipart body (S7-G7): `action_taken` trimmed, 1–4000 characters; one optional file. The
 * media type, size and duration checks are the report checks in the Action (D-24); 51200 KB is only the outer cap.
 */
final class SubmitFieldActionRequest extends FormRequest
{
    use RejectsUnknownFields;

    public const MAX_TEXT = 4000;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'action_taken' => ['required', 'string', 'max:'.self::MAX_TEXT, 'not_regex:/\x00/'],
            'attachment' => ['sometimes', 'file', 'max:51200'],
        ];
    }

    public function actionTaken(): string
    {
        return (string) $this->validated('action_taken');
    }

    public function attachment(): ?UploadedFile
    {
        $file = $this->file('attachment');

        return $file instanceof UploadedFile ? $file : null;
    }
}
