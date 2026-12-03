<?php

namespace App\Modules\Assignments\Http\Requests;

/** updateFieldUnit (D-37). `minProperties: 1`. */
final class UpdateFieldUnitRequest extends FieldUnitWriteRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'unit_type' => ['sometimes', 'required', 'string', 'max:50'],
            ...$this->locationRules(),
        ];
    }

    protected function requiresAtLeastOneField(): bool
    {
        return true;
    }
}
