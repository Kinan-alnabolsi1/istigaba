<?php

namespace App\Modules\Reporting\Http\Requests;

/** updateReportType (FR-036). `minProperties: 1`; lengths are checked after normalization. */
final class UpdateReportTypeRequest extends ReportTypeTextRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'category' => ['sometimes', 'required', 'string', 'max:50'],
            'name' => ['sometimes', 'required', 'string', 'max:100'],
            'responsible_authority' => ['sometimes', 'required', 'string', 'max:100'],
        ];
    }

    protected function requiresAtLeastOneField(): bool
    {
        return true;
    }
}
