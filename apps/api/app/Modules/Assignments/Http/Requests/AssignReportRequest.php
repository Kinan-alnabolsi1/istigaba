<?php

namespace App\Modules\Assignments\Http\Requests;

use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;

/** `assignReport` body (contract `AssignReportRequest`, `additionalProperties: false`). */
final class AssignReportRequest extends FormRequest
{
    use RejectsUnknownFields;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return ['field_unit_id' => ['required', 'integer', 'min:1', 'max:2147483647']];
    }

    public function fieldUnitId(): int
    {
        return (int) $this->validated('field_unit_id');
    }
}
