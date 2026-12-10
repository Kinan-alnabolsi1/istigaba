<?php

namespace App\Modules\Notifications\Http\Controllers;

use App\Modules\Notifications\Actions\ListMyNotificationsAction;
use App\Modules\Notifications\Actions\MarkAllNotificationsReadAction;
use App\Modules\Notifications\Actions\MarkNotificationReadAction;
use App\Modules\Notifications\DTOs\NotificationData;
use App\Modules\Notifications\Http\Requests\ListMyNotificationsRequest;
use App\Modules\Notifications\Http\Resources\MeNotificationResource;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** FR-011: own notification centre for every role. */
final class MyNotificationsController
{
    public function index(ListMyNotificationsRequest $request, ListMyNotificationsAction $action): JsonResponse
    {
        $filters = $request->filters();
        $page = $action->handle(self::caller($request), $filters);

        return response()->json([
            'data' => array_map(fn (NotificationData $n): array => (new MeNotificationResource($n))->toArray($request), $page['items']),
            'meta' => ['page' => $filters->page, 'per_page' => $filters->perPage, 'total' => $page['total'], 'unread_count' => $page['unread']],
        ]);
    }

    public function read(Request $request, string $notificationId, MarkNotificationReadAction $action): Response
    {
        $action->handle(self::caller($request), $notificationId);

        return response()->noContent();
    }

    public function readAll(Request $request, MarkAllNotificationsReadAction $action): Response
    {
        $action->handle(self::caller($request));

        return response()->noContent();
    }

    private static function caller(Request $request): string
    {
        $id = $request->user()?->getAuthIdentifier();
        if (! is_string($id)) {
            throw new AuthenticationException;
        }

        return $id;
    }
}
