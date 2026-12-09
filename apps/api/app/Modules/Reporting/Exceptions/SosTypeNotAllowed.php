<?php

namespace App\Modules\Reporting\Exceptions;

use App\Support\Exceptions\DomainException;

final class SosTypeNotAllowed extends DomainException
{
    public function status(): int
    {
        return 422;
    }

    public function errorCode(): string
    {
        return 'sos_type_not_allowed';
    }

    public function errors(): array
    {
        return ['report_type_id' => [(string) trans('errors.sos_type_not_allowed')]];
    }
}
