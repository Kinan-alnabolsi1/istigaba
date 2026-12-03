<?php

namespace App\Modules\Assignments\Http\Requests;

use App\Support\Http\FailsAsMalformedQuery;
use Illuminate\Foundation\Http\FormRequest;

/** listFieldUnits query (FR-021). A value that breaks its rule is 400 `malformed_request` (no 422 in this operation). */
final class ListFieldUnitsRequest extends FormRequest
{
    use FailsAsMalformedQuery;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'availability' => ['sometimes', 'string', 'in:available,busy,offline'],
            'unit_type' => ['sometimes', 'string', 'max:50'],
        ];
    }

    public function availability(): ?string
    {
        return $this->filled('availability') ? (string) $this->query('availability') : null;
    }

    public function unitType(): ?string
    {
        return $this->filled('unit_type') ? (string) $this->query('unit_type') : null;
    }
}
