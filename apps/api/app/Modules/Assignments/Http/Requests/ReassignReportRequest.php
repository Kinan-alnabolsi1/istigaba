<?php

namespace App\Modules\Assignments\Http\Requests;

use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;

/**
 * `reassignReport` body (S7-D5): target unit and an optional note, trimmed by the global middleware (blank =
 * none), at most 1000 characters.
 */
final class ReassignReportRequest extends FormRequest
{
    use RejectsUnknownFields;

    public const MAX_NOTE = 1000;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'field_unit_id' => ['required', 'integer', 'min:1', 'max:2147483647'],
            'note' => ['sometimes', 'nullable', 'string', 'max:'.self::MAX_NOTE, 'not_regex:/\x00/'],
        ];
    }

    public function fieldUnitId(): int
    {
        return (int) $this->validated('field_unit_id');
    }

    public function note(): ?string
    {
        $note = $this->validated('note');

        return is_string($note) && $note !== '' ? $note : null;
    }
}
