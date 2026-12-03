<?php

namespace App\Modules\Reporting\Exceptions;

use App\Support\Exceptions\DomainException;

/** 409 `protected_report_type` (D-25, S2 Q5): the SOS type keeps its name and category; its name is reserved. */
final class ProtectedReportType extends DomainException
{
    public function status(): int
    {
        return 409;
    }

    public function errorCode(): string
    {
        return 'protected_report_type';
    }
}
