<?php

namespace App\Modules\Reporting\Http\Requests;

use App\Support\Http\RejectsUnknownFields;
use App\Support\Text\Normalize;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Shared by createReportType / updateReportType (FR-036): normalizes the text fields before validation
 * (docs/plans/S2.md B1), so the contract's maxLength applies to what is stored and the duplicate and
 * reserved-name checks see the stored form.
 */
abstract class ReportTypeTextRequest extends FormRequest
{
    use RejectsUnknownFields;

    /** @return array<string, list<string>> */
    abstract public function rules(): array;

    protected function prepareForValidation(): void
    {
        $normalized = [];
        foreach (['category', 'name', 'responsible_authority'] as $field) {
            $value = $this->input($field);
            if (is_string($value)) {
                $normalized[$field] = Normalize::singleLine($value);
            }
        }
        $this->merge($normalized);
    }

    /** @return array{category?: string, name?: string, responsible_authority?: string} */
    public function changes(): array
    {
        /** @var array{category?: string, name?: string, responsible_authority?: string} */
        return $this->safe()->only(['category', 'name', 'responsible_authority']);
    }
}
