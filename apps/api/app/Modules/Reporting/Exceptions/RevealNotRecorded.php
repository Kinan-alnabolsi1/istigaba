<?php

namespace App\Modules\Reporting\Exceptions;

use App\Support\Exceptions\DomainException;

/**
 * 500 `internal_error` (FR-037, H4): the audit row of a reveal could not be written, so nothing is
 * revealed. Replaces the database exception so the reason and IP in its SQL bindings never reach a log.
 */
final class RevealNotRecorded extends DomainException
{
    public function __construct()
    {
        parent::__construct('The identity reveal audit entry could not be written.');
    }

    public function status(): int
    {
        return 500;
    }

    public function errorCode(): string
    {
        return 'internal_error';
    }
}
