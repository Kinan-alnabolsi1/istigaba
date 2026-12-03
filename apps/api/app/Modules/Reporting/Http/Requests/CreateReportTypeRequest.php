<?php

namespace App\Modules\Reporting\Http\Requests;

/** createReportType (FR-036). Lengths are checked after normalization. */
final class CreateReportTypeRequest extends ReportTypeTextRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'category' => ['required', 'string', 'max:50'],
            'name' => ['required', 'string', 'max:100'],
            'responsible_authority' => ['required', 'string', 'max:100'],
        ];
    }
}
