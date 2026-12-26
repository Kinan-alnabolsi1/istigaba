<?php

namespace App\Modules\Notifications\DTOs;

final readonly class AreaAlertData
{
    public function __construct(public string $id, public string $title, public string $description, public float $latitude, public float $longitude, public int $radius, public string $createdAt, public ?string $creatorId = null, public ?string $creatorName = null) {}

    /** @return array<string, mixed> */
    public function publicFields(): array
    {
        return ['id' => $this->id, 'title' => $this->title, 'hazard_description' => $this->description, 'center' => ['latitude' => $this->latitude, 'longitude' => $this->longitude], 'radius_m' => $this->radius, 'created_at' => $this->createdAt];
    }
}
