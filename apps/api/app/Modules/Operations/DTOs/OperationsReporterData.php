<?php

namespace App\Modules\Operations\DTOs;

/**
 * Contract `OperationsReporter`. For an anonymous report the query never selects identity columns,
 * so `displayName` and `phone` are null here and the Resource emits the fixed anonymous shape (H1).
 */
final readonly class OperationsReporterData
{
    public function __construct(
        public bool $isAnonymous,
        public ?string $displayName,
        public ?string $phone,
    ) {}
}
