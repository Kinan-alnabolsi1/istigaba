<?php

namespace App\Modules\AiDrafts\Exceptions;

use App\Support\Exceptions\DomainException;

/**
 * 503 `ai_component_unavailable` + `fallback: manual_report` (FR-014, NFR-020, S8 §3.8 ERR-MAP).
 * `inferenceAttempted` drives quota accounting (§3.7); `reason` is internal and never rendered or logged
 * with any text.
 */
final class AiComponentUnavailable extends DomainException
{
    public function __construct(
        public readonly bool $inferenceAttempted,
        public readonly string $reason,
    ) {
        parent::__construct('AI component unavailable.');
    }

    public function status(): int
    {
        return 503;
    }

    public function errorCode(): string
    {
        return 'ai_component_unavailable';
    }

    public function extraBody(): array
    {
        return ['fallback' => 'manual_report'];
    }
}
