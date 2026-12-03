<?php

namespace App\Modules\Reporting\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/** listReportTypes query (FR-008). The operation documents 422 for an unknown `purpose`. */
final class ListReportTypesRequest extends FormRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'purpose' => ['sometimes', 'string', 'in:manual_report,all'],
        ];
    }

    public function purpose(): string
    {
        return (string) $this->query('purpose', 'manual_report');
    }
}
