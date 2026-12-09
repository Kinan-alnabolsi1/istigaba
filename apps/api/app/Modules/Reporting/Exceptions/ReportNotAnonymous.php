<?php

namespace App\Modules\Reporting\Exceptions;

use App\Support\Exceptions\DomainException;

/** 409 `report_not_anonymous` (FR-037): only an anonymous report has a hidden identity to reveal. */
final class ReportNotAnonymous extends DomainException
{
    public function status(): int
    {
        return 409;
    }

    public function errorCode(): string
    {
        return 'report_not_anonymous';
    }
}
