<?php

namespace App\Modules\Operations\Actions;

use App\Modules\Operations\DTOs\StatisticsFilterData;
use App\Modules\Operations\Queries\StatisticsQuery;

final readonly class GetStatisticsHeatmapAction
{
    public function __construct(private StatisticsQuery $query) {}

    /** @return array{cells:list<array{center:array{latitude:float,longitude:float},count:int}>,cell_size_m:int} */
    public function handle(StatisticsFilterData $filters, int $metres): array
    {
        return ['cells' => $this->query->cells($filters, $metres), 'cell_size_m' => $metres];
    }
}
