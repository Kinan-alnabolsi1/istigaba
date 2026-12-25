<?php

namespace App\Modules\Chat\Http\Resources;

use App\Modules\Chat\DTOs\ChatMessageData;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin ChatMessageData */
final class OperationsChatMessageResource extends JsonResource
{
    /** @return array<string,mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, 'report_id' => $this->reportId,
            'sender' => ['role' => $this->fromCitizen ? 'citizen' : 'dispatcher', 'display_name' => $this->displayName],
            'message' => $this->message, 'sent_at' => $this->sentAt,
        ];
    }
}
