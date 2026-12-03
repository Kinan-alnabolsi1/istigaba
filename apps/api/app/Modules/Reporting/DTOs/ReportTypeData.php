<?php

namespace App\Modules\Reporting\DTOs;

/** Contract `ReportType` (FR-008). */
final readonly class ReportTypeData
{
    public function __construct(
        public int $id,
        public string $category,
        public string $name,
        public string $responsibleAuthority,
    ) {}
}
