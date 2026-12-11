<?php

namespace App\Modules\Assignments\Http\Requests;

use App\Modules\Assignments\DTOs\FieldAssignmentFilterData;
use App\Support\Http\FailsAsMalformedQuery;
use Illuminate\Foundation\Http\FormRequest;

/** `listFieldAssignments` query (S7-G3). A value that breaks its rule is 400 (no 422 in this operation). */
final class ListFieldAssignmentsRequest extends FormRequest
{
    use FailsAsMalformedQuery;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'mission_status' => ['sometimes', 'in:assigned,en_route,on_site,mission_completed,cancelled'],
            'active' => ['sometimes', 'in:true,false,1,0'],
            'report_id' => ['sometimes', 'uuid'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }

    public function filters(): FieldAssignmentFilterData
    {
        $status = $this->query('mission_status');
        $active = $this->query('active');
        $report = $this->query('report_id');

        return new FieldAssignmentFilterData(
            missionStatus: is_string($status) ? $status : null,
            active: is_string($active) ? in_array($active, ['true', '1'], true) : null,
            reportId: is_string($report) ? strtolower($report) : null,
            page: $this->integer('page', 1),
            perPage: $this->integer('per_page', 25),
        );
    }
}
