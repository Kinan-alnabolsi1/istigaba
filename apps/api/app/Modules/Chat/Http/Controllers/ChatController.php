<?php

namespace App\Modules\Chat\Http\Controllers;

use App\Modules\Chat\Actions\ListChatMessagesAction;
use App\Modules\Chat\Actions\SendChatMessageAction;
use App\Modules\Chat\DTOs\ChatMessageData;
use App\Modules\Chat\Http\Requests\ListChatMessagesRequest;
use App\Modules\Chat\Http\Requests\SendChatMessageRequest;
use App\Modules\Chat\Http\Resources\CitizenChatMessageResource;
use App\Modules\Chat\Http\Resources\OperationsChatMessageResource;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class ChatController
{
    public function index(ListChatMessagesRequest $request, string $reportId, ListChatMessagesAction $action): JsonResponse
    {
        $operations = $request->routeIs('chat.operations.*');
        $filters = $request->filters();
        $page = $action->handle($reportId, $operations ? null : self::caller($request), $filters);

        return response()->json([
            'data' => array_map(fn (ChatMessageData $message): array => self::project($message, $operations, $request), $page->items),
            'meta' => ['page' => $filters->page, 'per_page' => $filters->perPage, 'total' => $page->total],
        ])->header('Cache-Control', 'no-store, private');
    }

    public function store(SendChatMessageRequest $request, string $reportId, SendChatMessageAction $action): JsonResponse
    {
        $operations = $request->routeIs('chat.operations.*');
        $message = $action->handle($reportId, self::caller($request), $operations, $request->validated('message'));

        return response()->json(self::project($message, $operations, $request), 201)->header('Cache-Control', 'no-store, private');
    }

    /** @return array<string,mixed> */
    private static function project(ChatMessageData $message, bool $operations, Request $request): array
    {
        $resource = $operations ? new OperationsChatMessageResource($message) : new CitizenChatMessageResource($message);

        return $resource->toArray($request);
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
