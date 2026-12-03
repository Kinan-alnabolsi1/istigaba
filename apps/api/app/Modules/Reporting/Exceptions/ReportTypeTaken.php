<?php

namespace App\Modules\Reporting\Exceptions;

use App\Support\Exceptions\DomainException;

/** 409 `report_type_taken` (S2 Q4): another type has the same (category, name) under Normalize::key(). */
final class ReportTypeTaken extends DomainException
{
    public function status(): int
    {
        return 409;
    }

    public function errorCode(): string
    {
        return 'report_type_taken';
    }
}
