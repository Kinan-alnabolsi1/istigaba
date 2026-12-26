<?php

namespace App\Modules\Notifications\DTOs;

final readonly class CreateAlertData
{
    public function __construct(public string $title, public string $description, public float $latitude, public float $longitude, public int $radius) {}
}
