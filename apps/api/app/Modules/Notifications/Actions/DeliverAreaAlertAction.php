<?php

namespace App\Modules\Notifications\Actions;

use App\Modules\Notifications\DTOs\NewNotificationData;
use App\Modules\Notifications\Enums\NotificationType;
use App\Modules\Notifications\Events\GeographicAlertReceived;
use App\Modules\Notifications\Queries\AreaAlertQuery;
use Illuminate\Support\Facades\DB;

final readonly class DeliverAreaAlertAction
{
    public function __construct(private AreaAlertQuery $alerts, private CreateNotificationAction $create) {}

    /** @param list<string> $recipients */
    public function handle(string $id, array $recipients): void
    {
        DB::transaction(function () use ($id, $recipients): void {
            $alert = $this->alerts->one($id, false);
            foreach ($this->alerts->pending($id, $recipients) as $userId) {
                $notification = $this->create->handle(new NewNotificationData($userId, NotificationType::GeographicAlert, $alert->title, $alert->description, alertId: $id));
                event(new GeographicAlertReceived($userId, $alert, $notification->id));
            }
        }, 3);
    }
}
