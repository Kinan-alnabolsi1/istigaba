<?php

namespace App\Modules\Chat\DTOs;

final readonly class ChatMessageData
{
    public function __construct(
        public int $id, public string $reportId, public bool $fromCitizen, public string $message, public string $sentAt,
        public ?string $displayName
    ) {}
}
