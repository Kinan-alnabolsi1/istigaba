<?php

namespace App\Modules\Assignments\Exceptions;

use App\Support\Exceptions\DomainException;

/** 403 `forbidden`: the representative is not linked to a field unit, so no `/field/*` operation applies (S7-D8). */
final class NoFieldUnit extends DomainException
{
    public function status(): int
    {
        return 403;
    }

    public function errorCode(): string
    {
        return 'forbidden';
    }
}
