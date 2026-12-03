<?php

namespace App\Support\Exceptions;

/** 409 `invalid_state_transition`: the request is valid but not allowed in the resource's current state. */
final class InvalidStateTransition extends DomainException
{
    public function status(): int
    {
        return 409;
    }

    public function errorCode(): string
    {
        return 'invalid_state_transition';
    }
}
