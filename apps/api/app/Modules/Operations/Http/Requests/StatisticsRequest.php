<?php

namespace App\Modules\Operations\Http\Requests;

use App\Modules\Operations\DTOs\StatisticsFilterData;
use App\Modules\Operations\Http\ParsesReportInstant;
use App\Support\Http\RawQuery;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\ValidationException;
use Illuminate\Validation\Validator;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;

final class StatisticsRequest extends FormRequest
{
    use ParsesReportInstant;

    /** @return array<string,list<string>> */
    public function rules(): array
    {
        return ['from' => ['sometimes', 'string'], 'to' => ['sometimes', 'string'], 'category' => ['sometimes', 'string', 'max:50'], 'administrative_area' => ['sometimes', 'string', 'max:100']] + match (true) {
            $this->routeIs('statistics.heatmap') => ['cell_size_m' => ['sometimes', 'integer', 'min:100']],
            $this->routeIs('statistics.export') => ['dataset' => ['required', 'in:reports,statistics'], 'format' => ['required', 'in:xlsx,pdf']],
            default => [],
        };
    }

    /** @return array<string,string|list<string>> */
    public function validationData(): array
    {
        try {
            return RawQuery::parse($this, array_keys($this->rules()));
        } catch (ValidationException $e) {
            if ($this->routeIs('statistics.export')) {
                throw $e;
            }
            throw new BadRequestHttpException;
        }
    }

    protected function failedValidation(\Illuminate\Contracts\Validation\Validator $validator)
    {
        if (! $this->routeIs('statistics.export')) {
            throw new BadRequestHttpException;
        }
        parent::failedValidation($validator);
    }

    /** @return list<callable(Validator):void> */
    public function after(): array
    {
        return [static function (Validator $validator): void {
            $data = $validator->getData();
            $dates = [];
            foreach (['from', 'to'] as $key) {
                if (isset($data[$key])) {
                    $dates[$key] = self::instant($data[$key]);
                    if ($dates[$key] === null) {
                        $validator->errors()->add($key, (string) trans('validation.rfc3339_instant'));
                    }
                }
            }
            if (isset($dates['from'],$dates['to']) && $dates['from']->greaterThan($dates['to'])) {
                $validator->errors()->add('to', (string) trans('validation.date_range_reversed'));
            }
        }];
    }

    public function filters(): StatisticsFilterData
    {
        $data = $this->validated();

        return new StatisticsFilterData(self::instant($data['from'] ?? ''), self::instant($data['to'] ?? ''), $data['administrative_area'] ?? null, $data['category'] ?? null);
    }
}
