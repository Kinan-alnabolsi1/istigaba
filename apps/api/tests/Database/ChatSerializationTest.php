<?php

use App\Modules\Chat\Actions\SendChatMessageAction;
use App\Modules\Chat\Exceptions\ChatReportClosed;
use App\Modules\Operations\Queries\ReportWorkflowQuery;
use Illuminate\Broadcasting\BroadcastEvent;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;

// Separate PostgreSQL connections and real commits. Only this test's synthetic rows are removed.
it('FR-025 serializes close and concurrent sends on the same PostgreSQL row', function () {
    Queue::fake();
    $primary = DB::getDefaultConnection();
    $config = config('database.connections.'.$primary);
    expect($config['database'])->toEndWith('_test');
    Artisan::call('migrate', ['--force' => true]);
    config(['database.connections.chat_racer' => $config]);
    $racer = DB::connection('chat_racer');
    $racer->statement("SET lock_timeout='180ms'");
    $db = DB::connection($primary);
    $actor = (string) Str::uuid();
    $id = (string) Str::uuid();
    $role = $db->table('roles')->insertGetId(['name' => 'Chat '.Str::random(10)]);
    $type = null;
    try {
        $db->table('users')->insert(['id' => $actor, 'role_id' => $role, 'full_name' => 'Chat Test', 'email' => $actor.'@example.test', 'password_hash' => 'x']);
        $type = $db->table('report_types')->insertGetId(['name' => 'Chat '.Str::random(10), 'category' => 'Test', 'responsible_authority' => 'Test']);
        $db->table('reports')->insert(['id' => $id, 'reporter_id' => $actor, 'report_type_id' => $type, 'current_status' => 'received', 'source' => 'manual', 'created_at' => now(), 'updated_at' => now()]);
        $send = fn () => app(SendChatMessageAction::class)->handle($id, $actor, false, 'Test');
        $lock = fn () => app(ReportWorkflowQuery::class)->lock($id);
        $blocked = function (callable $work) use ($primary) {
            DB::setDefaultConnection('chat_racer');
            try {
                $work();
                $this->fail('Contending request did not wait for report lock');
            } catch (QueryException $e) {
                expect((string) $e->getCode())->toBe('55P03');
            } finally {
                DB::setDefaultConnection($primary);
            }
        };
        $db->beginTransaction();
        $first = $send();
        $blocked($lock);
        $blocked($send);
        Queue::assertNothingPushed();
        $db->commit();
        Queue::assertPushed(BroadcastEvent::class, 1);
        DB::setDefaultConnection('chat_racer');
        $next = $send();
        expect($next->id)->toBeGreaterThan($first->id);
        DB::setDefaultConnection($primary);
        $db->beginTransaction();
        $lock();
        $db->table('reports')->where('id', $id)->update(['current_status' => 'closed']);
        $blocked($send);
        $db->commit();
        DB::setDefaultConnection('chat_racer');
        expect($send)->toThrow(ChatReportClosed::class);
        expect($racer->table('chat_messages')->where('report_id', $id)->count())->toBe(2);
        Queue::assertPushed(BroadcastEvent::class, 2);
    } finally {
        DB::setDefaultConnection($primary);
        $db->rollBack(0);
        DB::purge('chat_racer');
        $db->table('chat_messages')->where('report_id', $id)->delete();
        $db->table('reports')->where('id', $id)->delete();
        $db->table('users')->where('id', $actor)->delete();
        if ($type !== null) {
            $db->table('report_types')->where('id', $type)->delete();
        }
        $db->table('roles')->where('id', $role)->delete();
    }
})->group('FR-025', 'FR-028');
