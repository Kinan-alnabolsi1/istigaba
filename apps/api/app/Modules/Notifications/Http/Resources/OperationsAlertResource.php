<?php

namespace App\Modules\Notifications\Http\Resources;

use App\Modules\Notifications\DTOs\AreaAlertData;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin AreaAlertData */
final class OperationsAlertResource extends JsonResource
{
    /** @return array<string,mixed> */
    public function toArray(Request $request): array
    {
        return $this->publicFields() + ['created_by' => ['id' => $this->creatorId, 'full_name' => $this->creatorName]];
    }
}
