<?php

namespace App\Modules\Chat\Http\Resources;

use App\Modules\Chat\DTOs\ChatMessageData;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin ChatMessageData */
final class CitizenChatMessageResource extends JsonResource
{
    /** @return array<string,mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, 'report_id' => $this->reportId,
            'sender_role' => $this->fromCitizen ? 'citizen' : 'operations_room', 'is_mine' => $this->fromCitizen,
            'message' => $this->message, 'sent_at' => $this->sentAt,
        ];
    }
}
