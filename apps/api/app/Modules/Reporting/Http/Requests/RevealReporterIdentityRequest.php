<?php

namespace App\Modules\Reporting\Http\Requests;

use App\Modules\Reporting\Actions\RecordFailedRevealAttemptAction;
use App\Support\Http\RejectsUnknownFields;
use Illuminate\Foundation\Http\FormRequest;

/**
 * revealAnonymousReporterIdentity body (FR-037, contract RevealIdentityRequest): a mandatory reason, non-blank
 * after trimming (global TrimStrings turns whitespace-only into null), at most 1000 characters (S4 Q3).
 */
final class RevealReporterIdentityRequest extends FormRequest
{
    use RejectsUnknownFields;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'reason' => ['required', 'string', 'max:'.RecordFailedRevealAttemptAction::MAX_REASON, 'not_regex:/\x00/'],
        ];
    }

    public function reason(): string
    {
        return (string) $this->validated('reason');
    }
}
