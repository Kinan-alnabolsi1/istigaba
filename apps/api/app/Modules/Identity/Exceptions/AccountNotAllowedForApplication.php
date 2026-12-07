<?php

namespace App\Modules\Identity\Exceptions;

use App\Support\Exceptions\DomainException;

/** 403: valid credentials for an account outside the application's allowed role. */
final class AccountNotAllowedForApplication extends DomainException
{
    public function status(): int
    {
        return 403;
    }

    public function errorCode(): string
    {
        return 'account_not_allowed_for_application';
    }
}
