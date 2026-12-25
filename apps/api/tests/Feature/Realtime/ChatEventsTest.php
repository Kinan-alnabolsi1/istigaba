<?php

use App\Modules\Chat\Events\ChatMessageCreated;
use App\Modules\Identity\Models\Role;
use Illuminate\Broadcasting\BroadcastEvent;
use Illuminate\Broadcasting\BroadcastManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Tests\Support\ChatFixture;

uses(RefreshDatabase::class);

it('FR-025 allows only a report owner and authorized dispatchers on a private report channel', function () {
    config(['broadcasting.default' => 'reverb', 'broadcasting.connections.reverb.key' => 'test-app-key', 'broadcasting.connections.reverb.secret' => 'test-app-secret', 'broadcasting.connections.reverb.app_id' => 'test-app']);
    app(BroadcastManager::class)->purge('reverb');
    require base_path('routes/channels.php');
    $f = new ChatFixture;
    $channel = 'private-report-chat.'.$f->id;
    $subscribe = fn ($user, $name) => $this->postJson('/broadcasting/auth', ['socket_id' => '1234.5678', 'channel_name' => $name], bearer($user));
    $subscribe($f->citizen, $channel)->assertOk();
    $subscribe($f->dispatcher, $channel)->assertOk();
    foreach ([Role::CITIZEN, Role::FIELD_UNIT_REPRESENTATIVE, Role::SYSTEM_ADMINISTRATOR] as $role) {
        $subscribe(userWithRole($role), $channel)->assertForbidden();
    }
    foreach (['report-chat.'.$f->id, 'private-report-chat.invalid', 'private-report-chat.'.fake()->uuid()] as $bad) {
        $subscribe($f->dispatcher, $bad)->assertForbidden();
    }
    $f->revoke();
    $subscribe($f->dispatcher, $channel)->assertForbidden();
})->group('FR-025', 'NFR-007');

it('FR-025 queues an identity-free activity hint after commit only and suppresses rollbacks', function () {
    $f = new ChatFixture;
    Queue::fake();
    $post = fn ($audience, $user) => $this->postJson($f->path($audience), ['message' => 'private-canary'], bearer($user))->assertCreated()->assertMatchesContract()->json('id');
    DB::beginTransaction();
    $post('me', $f->citizen);
    Queue::assertNothingPushed();
    DB::rollBack();
    Queue::assertNothingPushed();
    expect(DB::table('chat_messages')->count())->toBe(0);
    $ids = [$post('me', $f->citizen), $post('operations', $f->dispatcher)];
    DB::table('reports')->where('id', $f->id)->update(['current_status' => 'closed']);
    $this->postJson($f->path(), ['message' => 'late'], bearer($f->citizen))->assertConflict()->assertMatchesContract();
    Queue::assertPushed(BroadcastEvent::class, 2);
    foreach (Queue::pushedJobs()[BroadcastEvent::class] as $job) {
        $event = $job['job']->event;
        expect($job['queue'])->toBe('broadcasts')->and($event)->toBeInstanceOf(ChatMessageCreated::class);
        $wire = $event->broadcastWith();
        expect($wire['event'])->toBe('chat.message.created')->and($wire['data'])->toEqual(['id' => array_shift($ids), 'report_id' => $f->id])
            ->and((string) $event->broadcastOn())->toBe('private-report-chat.'.$f->id)
            ->and(unserialize(serialize($event))->broadcastWith())->toBe($wire);
        foreach (['private-canary', 'Canary', $f->citizen->id, $f->dispatcher->id] as $secret) {
            expect(serialize($job['job']))->not->toContain($secret);
        }
    }
})->group('FR-025', 'NFR-013');
