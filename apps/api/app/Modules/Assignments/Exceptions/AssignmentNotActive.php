<?php

namespace App\Modules\Assignments\Exceptions;

use App\Support\Exceptions\DomainException;

/** 409 `assignment_not_active`: the assignment was cancelled (reassignment or early closure). */
final class AssignmentNotActive extends DomainException
{
    public function status(): int
    {
        return 409;
    }

    public function errorCode(): string
    {
        return 'assignment_not_active';
    }
}
