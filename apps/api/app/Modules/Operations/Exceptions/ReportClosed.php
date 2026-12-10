<?php

namespace App\Modules\Operations\Exceptions;

use App\Support\Exceptions\DomainException;

/** 409 `report_closed`: A closed report accepts no edits (D-28). */
final class ReportClosed extends DomainException
{
    public function status(): int
    {
        return 409;
    }

    public function errorCode(): string
    {
        return 'report_closed';
    }
}
