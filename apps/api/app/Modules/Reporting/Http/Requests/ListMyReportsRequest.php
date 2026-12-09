<?php

namespace App\Modules\Reporting\Http\Requests;

use App\Modules\Reporting\DTOs\MyReportsFilterData;
use App\Modules\Reporting\Enums\ReportStatus;
use App\Support\Http\RawQuery;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;
use InvalidArgumentException;

/** `listMyReports` query (FR-010). Parsed from the raw query string (openapi `ReportStatusFilter`). */
final class ListMyReportsRequest extends FormRequest
{
    /** @var list<string>|null */
    private ?array $statuses = null;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'status' => ['sometimes', 'array'],
            'source' => ['sometimes', 'in:sos,manual,ai_bot'],
            'sort' => ['sometimes', 'in:-created_at,created_at'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'between:1,100'],
        ];
    }

    /** @return array<string, string|list<string>> */
    public function validationData(): array
    {
        return RawQuery::parse($this, ['status', 'source', 'sort', 'page', 'per_page'], ['status']);
    }

    /** @return array<int, callable(Validator): void> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            $raw = $validator->getData()['status'] ?? null;
            if (! is_array($raw)) {
                return;
            }
            try {
                $this->statuses = ReportStatus::parseFilter(array_values(array_map('strval', $raw)));
            } catch (InvalidArgumentException $e) {
                $validator->errors()->add('status', (string) trans('validation.status_'.$e->getMessage()));
            }
        }];
    }

    public function filters(): MyReportsFilterData
    {
        /** @var array{source?: string, sort?: string, page?: string, per_page?: string} $data */
        $data = $this->validated();

        return new MyReportsFilterData(
            $this->statuses,
            $data['source'] ?? null,
            ($data['sort'] ?? '-created_at') === 'created_at',
            (int) ($data['page'] ?? 1),
            (int) ($data['per_page'] ?? 25),
        );
    }
}
