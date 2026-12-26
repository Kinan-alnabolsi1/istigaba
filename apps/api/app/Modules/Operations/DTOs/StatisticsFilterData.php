<?php

namespace App\Modules\Operations\DTOs;

use Carbon\CarbonImmutable;

final readonly class StatisticsFilterData
{
    public function __construct(public ?CarbonImmutable $from, public ?CarbonImmutable $to, public ?string $area, public ?string $category) {}

    /** @return array<string,string> */
    public function period(): array
    {
        return array_filter(['from' => $this->from?->toISOString(), 'to' => $this->to?->toISOString()]);
    }
}
