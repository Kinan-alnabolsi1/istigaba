<?php

namespace App\Modules\Reporting\DTOs;

final readonly class MyReportsFilterData
{
    /** @param list<string>|null $statuses null = no status filter */
    public function __construct(
        public ?array $statuses,
        public ?string $source,
        public bool $oldestFirst,
        public int $page,
        public int $perPage,
    ) {}
}
