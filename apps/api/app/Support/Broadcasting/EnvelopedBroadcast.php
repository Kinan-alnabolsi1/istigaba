<?php

namespace App\Support\Broadcasting;

use Carbon\CarbonImmutable;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Support\Str;

/**
 * Base for every public realtime event (REALTIME_EVENTS.md §1, S6-D7). Broadcast only after the database
 * transaction commits, on the `broadcasts` queue. Echo receives `broadcastAs()` (the dotted name) and the
 * envelope `{event, event_id, occurred_at, data}`; `data()` must be an identity-free projection (H1, §2).
 */
abstract class EnvelopedBroadcast implements ShouldBroadcast, ShouldDispatchAfterCommit
{
    public readonly string $eventId;

    public readonly string $occurredAt;

    public function __construct()
    {
        $this->eventId = (string) Str::uuid();
        $this->occurredAt = CarbonImmutable::now('UTC')->toIso8601ZuluString();
    }

    /** The dotted event name, e.g. `report.created`. */
    abstract public function broadcastAs(): string;

    /** @return array<string, mixed> */
    abstract protected function data(): array;

    /** @return array{event: string, event_id: string, occurred_at: string, data: array<string, mixed>} */
    public function broadcastWith(): array
    {
        return [
            'event' => $this->broadcastAs(),
            'event_id' => $this->eventId,
            'occurred_at' => $this->occurredAt,
            'data' => $this->data(),
        ];
    }

    public function broadcastQueue(): string
    {
        return 'broadcasts';
    }
}
