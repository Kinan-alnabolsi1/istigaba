<?php

namespace App\Modules\Assignments\DTOs;

/** Contract `FieldReporter` (D-19): display name of an identified reporter only, or the anonymous label. */
final readonly class FieldReporterData
{
    public const ANONYMOUS_LABEL = 'Anonymous Reporter';

    public function __construct(
        public bool $isAnonymous,
        public string $displayName,
    ) {}
}
