<?php

namespace App\Modules\Notifications\Http\Requests;

use App\Modules\Notifications\DTOs\NotificationFilterData;
use App\Modules\Notifications\Enums\NotificationType;
use App\Support\Http\FailsAsMalformedQuery;
use Illuminate\Foundation\Http\FormRequest;

/** `listMyNotifications` query (FR-011). A value that breaks its rule is 400 (no 422 in this operation). */
final class ListMyNotificationsRequest extends FormRequest
{
    use FailsAsMalformedQuery;

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'is_read' => ['sometimes', 'in:true,false,1,0'],
            'type' => ['sometimes', 'in:status_update,assignment,closure,geographic_alert'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }

    public function filters(): NotificationFilterData
    {
        $read = $this->query('is_read');
        $type = $this->query('type');

        return new NotificationFilterData(
            isRead: is_string($read) ? in_array($read, ['true', '1'], true) : null,
            type: is_string($type) ? NotificationType::from($type) : null,
            page: $this->integer('page', 1),
            perPage: $this->integer('per_page', 25),
        );
    }
}
