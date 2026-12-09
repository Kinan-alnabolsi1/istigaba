<?php

namespace App\Modules\Operations\DTOs;

final readonly class StaffRefData
{
    public function __construct(public string $id, public string $fullName) {}
}
