<?php

namespace App\Modules\Operations\Exceptions;

use App\Support\Exceptions\DomainException;

/** 409 `report_already_closed`: Closing an already closed report (STATE_TRANSITIONS §1.3). */
final class ReportAlreadyClosed extends DomainException
{
    public function status(): int
    {
        return 409;
    }

    public function errorCode(): string
    {
        return 'report_already_closed';
    }
}
