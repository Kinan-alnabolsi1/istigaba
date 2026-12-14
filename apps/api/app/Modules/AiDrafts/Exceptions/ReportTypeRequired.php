<?php

namespace App\Modules\AiDrafts\Exceptions;

use App\Support\Exceptions\DomainException;

/** 422 `report_type_required`: a draft without a type can't become a report (FR-017). */
final class ReportTypeRequired extends DomainException
{
    public function __construct()
    {
        parent::__construct('A report type is required.');
    }

    public function status(): int
    {
        return 422;
    }

    public function errorCode(): string
    {
        return 'report_type_required';
    }
}
