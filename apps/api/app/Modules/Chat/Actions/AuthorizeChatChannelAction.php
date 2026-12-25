<?php

namespace App\Modules\Chat\Actions;

use App\Modules\Identity\Actions\GetUserAccessAction;
use App\Modules\Reporting\Actions\GetChatReportAction;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;

final readonly class AuthorizeChatChannelAction
{
    public function __construct(private GetUserAccessAction $access, private GetChatReportAction $reports) {}

    public function handle(string $userId, string $reportId): bool
    {
        try {
            $access = $this->access->handle($userId);
            if ($access->role === 'Citizen') {
                $this->reports->handle($reportId, $userId);
            } elseif ($access->role === 'Dispatcher' && $access->can('chat.use')) {
                $this->reports->handle($reportId, null);
            } else {
                return false;
            }

            return true;
        } catch (AuthenticationException|ModelNotFoundException) {
            return false;
        }
    }
}
