<?php

namespace App\Modules\Identity\Exceptions;

use App\Support\Exceptions\DomainException;

/** 409 `cannot_modify_self` (S2 Q4/Q7): an administrator cannot deactivate themselves or change their own role or unit. */
final class CannotModifySelf extends DomainException
{
    public function status(): int
    {
        return 409;
    }

    public function errorCode(): string
    {
        return 'cannot_modify_self';
    }
}
