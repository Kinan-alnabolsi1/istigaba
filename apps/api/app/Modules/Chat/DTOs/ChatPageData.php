<?php

namespace App\Modules\Chat\DTOs;

final readonly class ChatPageData
{
    /** @param list<ChatMessageData> $items */
    public function __construct(public array $items, public int $total) {}
}
