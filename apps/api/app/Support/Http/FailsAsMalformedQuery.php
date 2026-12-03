<?php

namespace App\Support\Http;

use Illuminate\Contracts\Validation\Validator;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;

/**
 * For list FormRequests whose operation documents 400 and no 422 (listUsers, listFieldUnits,
 * listAuditLogs): a query value that fails its rule is a malformed query string, 400
 * `malformed_request` (contract `BadRequest`), not a field validation error.
 */
trait FailsAsMalformedQuery
{
    protected function failedValidation(Validator $validator)
    {
        throw new BadRequestHttpException('Malformed query string.');
    }
}
