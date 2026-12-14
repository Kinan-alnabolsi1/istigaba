<?php

namespace App\Modules\AiDrafts\Http\Requests;

use App\Support\Http\ParsesJsonObjectBody;
use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;

/**
 * updateAiDraft (FR-016, FR-009). At least one field; `input_text` can't be changed (unknown → 422).
 * L-5: the proposed description is at most 4000 code points (the manual-report rule), never truncated.
 */
final class UpdateAiDraftRequest extends FormRequest
{
    use ParsesJsonObjectBody;
    use RejectsUnknownFields;

    private const MAX_DESCRIPTION = 4000;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'extracted_type_id' => ['sometimes', 'bail', 'required', 'integer:strict', 'between:-2147483648,2147483647'],
            'extracted_severity' => ['sometimes', 'required', 'in:low,medium,high,critical'],
            'extracted_location_text' => ['sometimes', 'string', 'max:255', 'not_regex:/\x00/'],
            'extracted_description' => ['sometimes', 'string', 'max:'.self::MAX_DESCRIPTION, 'not_regex:/\x00/'],
            'is_anonymous' => ['sometimes', 'required', 'boolean:strict'],
        ];
    }

    protected function requiresAtLeastOneField(): bool
    {
        return true;
    }

    /** @return array<string|int, mixed> */
    public function validationData(): array
    {
        return $this->jsonObjectBody();
    }

    /** @return array<string, mixed> only the fields the citizen sent */
    public function edits(): array
    {
        /** @var array<string, mixed> */
        return $this->validated();
    }
}
