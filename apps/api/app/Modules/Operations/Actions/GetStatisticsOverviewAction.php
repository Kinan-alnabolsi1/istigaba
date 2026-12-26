<?php

namespace App\Modules\Operations\Actions;

use App\Modules\Operations\DTOs\StatisticsFilterData;
use App\Modules\Operations\Queries\StatisticsQuery;

final readonly class GetStatisticsOverviewAction
{
    public function __construct(private StatisticsQuery $query) {}

    /** @return array{period:object,total_reports:int,by_category:object,by_status:object,by_severity:object,by_source:object,avg_response_time_seconds:?float,confirmation_rate:null} */
    public function handle(StatisticsFilterData $filters): array
    {
        $groups = ['category' => [], 'source' => [], 'status' => [], 'severity' => []];
        $total = $responses = 0;
        $seconds = 0.0;
        foreach ($this->query->groups($filters) as $row) {
            $total += (int) $row->n;
            $responses += (int) $row->responses;
            $seconds += (float) $row->seconds;
            foreach (array_keys($groups) as $name) {
                $key = (string) $row->{$name};
                $groups[$name][$key] = ($groups[$name][$key] ?? 0) + (int) $row->n;
            }
        }

        return ['period' => (object) $filters->period(), 'total_reports' => $total, 'by_category' => (object) $groups['category'],
            'by_severity' => (object) $groups['severity'], 'by_source' => (object) $groups['source'], 'by_status' => (object) $groups['status'],
            'avg_response_time_seconds' => $responses === 0 ? null : round($seconds / $responses, 3),
            // D-14: closure reasons are free text. A reliable numerator does not exist.
            'confirmation_rate' => null];
    }
}
