<?php

namespace App\Modules\Chat\DTOs;

final readonly class ChatFilterData
{
    public function __construct(public int $page, public int $perPage, public ?int $afterId) {}
}
