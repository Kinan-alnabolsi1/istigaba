<?php

namespace App\Modules\Operations\Http\Requests;

use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;

/**
 * `closeReport` body (FR-028, contract `CloseReportRequest`): a mandatory reason, non-blank after trimming
 * (the global middleware turns whitespace-only into null), at most 1000 characters (S6-D13).
 */
final class CloseReportRequest extends FormRequest
{
    use RejectsUnknownFields;

    public const MAX_REASON = 1000;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'close_reason' => ['required', 'string', 'max:'.self::MAX_REASON, 'not_regex:/\x00/'],
        ];
    }

    public function reason(): string
    {
        return (string) $this->validated('close_reason');
    }
}
