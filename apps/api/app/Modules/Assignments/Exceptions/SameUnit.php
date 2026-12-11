<?php

namespace App\Modules\Assignments\Exceptions;

use App\Support\Exceptions\DomainException;

/** 409 `same_unit`: a reassignment must target another unit (S7-D5). */
final class SameUnit extends DomainException
{
    public function status(): int
    {
        return 409;
    }

    public function errorCode(): string
    {
        return 'same_unit';
    }
}
