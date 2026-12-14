<?php

namespace App\Modules\AiDrafts\Exceptions;

use App\Support\Exceptions\DomainException;

/**
 * 422 `input_too_long` on `input_text` (text create only, L-3): rejected by the ai-service before any
 * inference, so it is not counted in the quota. Never a 503 (S8 §3.8 F2).
 */
final class AiInputTooLong extends DomainException
{
    public function __construct()
    {
        parent::__construct('Input text too long for the assistant.');
    }

    public function status(): int
    {
        return 422;
    }

    public function errorCode(): string
    {
        return 'input_too_long';
    }

    public function errors(): array
    {
        return ['input_text' => [(string) trans('errors.input_too_long')]];
    }
}
