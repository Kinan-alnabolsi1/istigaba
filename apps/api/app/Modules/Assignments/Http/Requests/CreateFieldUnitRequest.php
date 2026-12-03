<?php

namespace App\Modules\Assignments\Http\Requests;

/** createFieldUnit (D-37). */
final class CreateFieldUnitRequest extends FieldUnitWriteRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:150'],
            'unit_type' => ['required', 'string', 'max:50'],
            ...$this->locationRules(),
        ];
    }
}
