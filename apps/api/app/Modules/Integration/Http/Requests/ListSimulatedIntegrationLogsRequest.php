<?php

namespace App\Modules\Integration\Http\Requests;

use App\Support\Http\FailsAsMalformedQuery;
use Illuminate\Foundation\Http\FormRequest;

/** `listSimulatedIntegrationLogs` query (FR-039). A value that breaks its rule is 400 (no 422 in this operation). */
final class ListSimulatedIntegrationLogsRequest extends FormRequest
{
    use FailsAsMalformedQuery;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'assignment_id' => ['sometimes', 'uuid'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }

    public function assignmentId(): ?string
    {
        $id = $this->query('assignment_id');

        return is_string($id) ? $id : null;
    }
}
