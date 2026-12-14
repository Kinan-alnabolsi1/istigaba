<?php

namespace App\Modules\AiDrafts\Http\Requests;

use App\Support\Http\ParsesJsonObjectBody;
use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;

/**
 * createAiDraftFromText (FR-013). `{input_text, is_anonymous?}` only (additionalProperties: false, so no
 * identity can ride along, NFR-014). No maximum length: the 32 KiB body cap (L-1) and `input_too_long`
 * (L-3) are the limits; the text is never truncated.
 */
final class CreateAiTextDraftRequest extends FormRequest
{
    use ParsesJsonObjectBody;
    use RejectsUnknownFields;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'input_text' => ['required', 'string'],
            'is_anonymous' => ['sometimes', 'required', 'boolean:strict'],
        ];
    }

    /** @return array<string|int, mixed> */
    public function validationData(): array
    {
        return $this->jsonObjectBody();
    }

    public function inputText(): string
    {
        return (string) $this->validated('input_text');
    }

    public function isAnonymous(): bool
    {
        return (bool) $this->validated('is_anonymous', false);
    }
}
