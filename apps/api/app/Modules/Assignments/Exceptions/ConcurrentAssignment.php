<?php

namespace App\Modules\Assignments\Exceptions;

use App\Support\Exceptions\DomainException;

/** 409 `concurrent_assignment`: the partial unique index refused a second active assignment (STATE_TRANSITIONS §2.1). */
final class ConcurrentAssignment extends DomainException
{
    public function status(): int
    {
        return 409;
    }

    public function errorCode(): string
    {
        return 'concurrent_assignment';
    }
}
