<?php

namespace App\Modules\Operations\Http\Requests;

use App\Modules\Reporting\Enums\ReportStatus;
use App\Support\Http\RawQuery;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;
use InvalidArgumentException;

/**
 * Filters shared by `listOperationsReports` and `getOperationsMapReports` (FR-020). The raw query rules of
 * `ReportStatusFilter` apply to every parameter. Dates are strict RFC3339 instants normalized to UTC.
 */
abstract class OperationsReportFilterRequest extends FormRequest
{
    private const RFC3339 = '/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/D';

    /** @var list<string>|null */
    private ?array $statuses = null;

    private ?CarbonImmutable $from = null;

    private ?CarbonImmutable $to = null;

    /** @return array<string, list<string>> */
    protected function filterRules(): array
    {
        return [
            'status' => ['sometimes', 'array'],
            'report_type_id' => ['sometimes', 'integer', 'min:1'],
            'category' => ['sometimes', 'string', 'max:50'],
            'severity' => ['sometimes', 'in:low,medium,high,critical'],
            'source' => ['sometimes', 'in:sos,manual,ai_bot'],
            'administrative_area' => ['sometimes', 'string', 'max:100'],
            'created_from' => ['sometimes', 'string'],
            'created_to' => ['sometimes', 'string'],
        ];
    }

    /**
     * @param  list<string>  $extraKeys
     * @return array<string, string|list<string>>
     */
    protected function rawFilters(array $extraKeys): array
    {
        return RawQuery::parse($this, [
            'status', 'report_type_id', 'category', 'severity', 'source', 'administrative_area', 'created_from', 'created_to', ...$extraKeys,
        ], ['status']);
    }

    protected function checkFilters(Validator $validator): void
    {
        $data = $validator->getData();
        if (isset($data['status']) && is_array($data['status'])) {
            try {
                $this->statuses = ReportStatus::parseFilter(array_values(array_map('strval', $data['status'])));
            } catch (InvalidArgumentException $e) {
                $validator->errors()->add('status', (string) trans('validation.status_'.$e->getMessage()));
            }
        }
        foreach (['created_from' => 'from', 'created_to' => 'to'] as $field => $property) {
            if (isset($data[$field]) && is_string($data[$field])) {
                $instant = self::instant($data[$field]);
                if ($instant === null) {
                    $validator->errors()->add($field, (string) trans('validation.rfc3339_instant'));
                }
                $this->{$property} = $instant;
            }
        }
        if ($this->from !== null && $this->to !== null && $this->from->greaterThan($this->to)) {
            $validator->errors()->add('created_to', (string) trans('validation.date_range_reversed'));
        }
    }

    /** @return list<string>|null */
    protected function statuses(): ?array
    {
        return $this->statuses;
    }

    protected function createdFrom(): ?CarbonImmutable
    {
        return $this->from;
    }

    protected function createdTo(): ?CarbonImmutable
    {
        return $this->to;
    }

    private static function instant(string $value): ?CarbonImmutable
    {
        if (preg_match(self::RFC3339, $value, $m) !== 1
            || ! checkdate((int) $m[2], (int) $m[3], (int) $m[1])
            || (int) $m[4] > 23 || (int) $m[5] > 59 || (int) $m[6] > 59) {
            return null;
        }
        if ($m[8] !== 'Z' && ((int) substr($m[8], 1, 2) > 23 || (int) substr($m[8], 4, 2) > 59)) {
            return null;
        }

        return CarbonImmutable::parse($value)->utc();
    }
}
