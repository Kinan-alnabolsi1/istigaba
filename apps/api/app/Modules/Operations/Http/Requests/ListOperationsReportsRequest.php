<?php

namespace App\Modules\Operations\Http\Requests;

use App\Modules\Operations\DTOs\OperationsReportFilterData;
use Illuminate\Validation\Validator;

/** `listOperationsReports` (FR-020, FR-022). */
final class ListOperationsReportsRequest extends OperationsReportFilterRequest
{
    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [...$this->filterRules(),
            'sort' => ['sometimes', 'in:priority,created_at,-created_at'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'between:1,100'],
        ];
    }

    /** @return array<string, string|list<string>> */
    public function validationData(): array
    {
        return $this->rawFilters(['sort', 'page', 'per_page']);
    }

    /** @return array<int, callable(Validator): void> */
    public function after(): array
    {
        return [fn (Validator $validator) => $this->checkFilters($validator)];
    }

    public function filters(): OperationsReportFilterData
    {
        /** @var array<string, string> $data */
        $data = $this->validated();

        return new OperationsReportFilterData(
            statuses: $this->statuses(),
            reportTypeId: isset($data['report_type_id']) ? (int) $data['report_type_id'] : null,
            category: $data['category'] ?? null,
            severity: $data['severity'] ?? null,
            source: $data['source'] ?? null,
            administrativeArea: $data['administrative_area'] ?? null,
            createdFrom: $this->createdFrom(),
            createdTo: $this->createdTo(),
            sort: $data['sort'] ?? 'priority',
            page: (int) ($data['page'] ?? 1),
            perPage: (int) ($data['per_page'] ?? 25),
        );
    }
}
