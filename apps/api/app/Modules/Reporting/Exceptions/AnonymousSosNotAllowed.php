<?php

namespace App\Modules\Reporting\Exceptions;

use App\Support\Exceptions\DomainException;

/** 422 `anonymous_sos_not_allowed` (FR-009): an SOS body may not carry `is_anonymous`, not even `false`. */
final class AnonymousSosNotAllowed extends DomainException
{
    public function status(): int
    {
        return 422;
    }

    public function errorCode(): string
    {
        return 'anonymous_sos_not_allowed';
    }

    public function errors(): array
    {
        return ['is_anonymous' => [(string) trans('errors.anonymous_sos_not_allowed')]];
    }
}
