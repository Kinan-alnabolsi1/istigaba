<?php

namespace App\Modules\Operations\Http\Requests;

use App\Modules\Operations\DTOs\OperationsReportFilterData;
use Illuminate\Validation\Validator;

/** `getOperationsMapReports` (FR-019, FR-020). `bbox` = min_lon,min_lat,max_lon,max_lat in WGS84. */
final class GetOperationsMapReportsRequest extends OperationsReportFilterRequest
{
    /** @var array{0: float, 1: float, 2: float, 3: float}|null */
    private ?array $box = null;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [...$this->filterRules(), 'bbox' => ['sometimes', 'string', 'regex:/^-?\d+(\.\d+)?(,-?\d+(\.\d+)?){3}$/D']];
    }

    /** @return array<string, string|list<string>> */
    public function validationData(): array
    {
        return $this->rawFilters(['bbox']);
    }

    /** @return array<int, callable(Validator): void> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            $this->checkFilters($validator);
            $raw = $validator->getData()['bbox'] ?? null;
            if (! is_string($raw) || preg_match('/^-?\d+(\.\d+)?(,-?\d+(\.\d+)?){3}$/D', $raw) !== 1) {
                return;
            }
            [$minLon, $minLat, $maxLon, $maxLat] = array_map('floatval', explode(',', $raw));
            if ($minLon < -180 || $maxLon > 180 || $minLat < -90 || $maxLat > 90 || $minLon > $maxLon || $minLat > $maxLat) {
                $validator->errors()->add('bbox', (string) trans('validation.bbox'));

                return;
            }
            $this->box = [$minLon, $minLat, $maxLon, $maxLat];
        }];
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
            bbox: $this->box,
        );
    }
}
