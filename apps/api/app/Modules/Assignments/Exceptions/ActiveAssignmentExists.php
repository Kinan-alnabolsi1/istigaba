<?php

namespace App\Modules\Assignments\Exceptions;

use App\Support\Exceptions\DomainException;

/** 409 `active_assignment_exists`: the report already has a non-cancelled assignment (S7-D3). */
final class ActiveAssignmentExists extends DomainException
{
    public function status(): int
    {
        return 409;
    }

    public function errorCode(): string
    {
        return 'active_assignment_exists';
    }
}
