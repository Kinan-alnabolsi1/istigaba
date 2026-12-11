<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Identity\Actions\ListUnitRepresentativeIdsAction;
use App\Modules\Notifications\Actions\CreateNotificationAction;
use App\Modules\Notifications\DTOs\NewNotificationData;
use App\Modules\Notifications\Enums\NotificationText;
use App\Modules\Notifications\Enums\NotificationType;

/**
 * One `assignment` notification per active representative of a unit (S7-D7, D-22b), inside the caller's
 * transaction. System text only: no reporter identity, staff name or unit name.
 */
final readonly class NotifyUnitRepresentativesAction
{
    public function __construct(
        private ListUnitRepresentativeIdsAction $representatives,
        private CreateNotificationAction $notify,
    ) {}

    public function handle(int $fieldUnitId, NotificationText $text, string $reportId): void
    {
        foreach ($this->representatives->handle($fieldUnitId) as $userId) {
            $this->notify->handle(new NewNotificationData(
                userId: $userId,
                type: NotificationType::Assignment,
                title: $text->title(),
                body: $text->body(),
                reportId: $reportId,
            ));
        }
    }
}
