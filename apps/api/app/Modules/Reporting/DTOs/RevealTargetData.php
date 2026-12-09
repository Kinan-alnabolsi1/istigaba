<?php

namespace App\Modules\Reporting\DTOs;

/** The two report facts a reveal needs before the audit row is written: anonymity and the reporter id. */
final readonly class RevealTargetData
{
    public function __construct(
        public string $reportId,
        public bool $isAnonymous,
        public string $reporterId,
    ) {}
}
