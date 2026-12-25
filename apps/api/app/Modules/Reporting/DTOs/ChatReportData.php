<?php

namespace App\Modules\Reporting\DTOs;

final readonly class ChatReportData
{
    public function __construct(public string $id, public string $ownerId, public bool $anonymous, public bool $closed) {}
}
