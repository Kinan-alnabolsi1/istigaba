<?php

use App\Modules\Chat\Actions\AuthorizeChatChannelAction;
use App\Modules\Identity\Actions\AuthorizeRealtimeChannelAction;
use App\Modules\Identity\Models\User;
use Illuminate\Support\Facades\Broadcast;

/*
| Private channels (REALTIME_EVENTS §1, S6-D6). Laravel strips the `private-` prefix: `operations` is
| `private-operations`. Authorized at `POST /broadcasting/auth` (Bearer JWT, outside /api/v1, S6-D5).
*/

Broadcast::channel('operations', fn (User $user): bool => app(AuthorizeRealtimeChannelAction::class)->operations($user->id), ['guards' => ['api']]);

Broadcast::channel('user.{userId}', fn (User $user, string $userId): bool => app(AuthorizeRealtimeChannelAction::class)->user($user->id, $userId), ['guards' => ['api']]);

Broadcast::channel('field-unit.{fieldUnitId}', fn (User $user, string $fieldUnitId): bool => app(AuthorizeRealtimeChannelAction::class)->fieldUnit($user->id, $fieldUnitId), ['guards' => ['api']]);

Broadcast::channel('report-chat.{reportId}', fn (User $user, string $reportId): bool => app(AuthorizeChatChannelAction::class)->handle($user->id, $reportId), ['guards' => ['api']]);
