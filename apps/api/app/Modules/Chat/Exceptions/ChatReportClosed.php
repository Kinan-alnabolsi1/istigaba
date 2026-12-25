<?php

namespace App\Modules\Chat\Exceptions;

use App\Support\Exceptions\DomainException;

final class ChatReportClosed extends DomainException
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
