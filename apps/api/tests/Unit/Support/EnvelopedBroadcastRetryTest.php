<?php

use App\Modules\Assignments\Events\AssignmentStatusChanged;
use Illuminate\Broadcasting\BroadcastEvent;

/*
| STATE_TRANSITIONS §2.3: when the broadcast fails after commit, "the request still succeeds and the broadcast is
| retried by the queue". Found in the S7 realtime check: with Reverb down for a few seconds the job failed once
| and was dropped. Every enveloped event now carries its own retry policy (the event_id stays the same, so
| clients still de-duplicate).
*/

it('NFR-002 NFR-004 a failed broadcast is retried with backoff and keeps its event_id', function () {
    $event = new AssignmentStatusChanged(2, 'a-1', 'r-1', 'en_route', '2026-12-11T13:04:48Z', 'en_route');
    $job = new BroadcastEvent($event);

    expect($job->tries)->toBe(5)
        ->and($job->backoff)->toBe([2, 5, 10, 30])
        ->and(unserialize(serialize($job))->event->broadcastWith()['event_id'])->toBe($event->eventId);
})->group('NFR-002', 'NFR-004');
