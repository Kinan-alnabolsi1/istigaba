<?php

use App\Modules\AiDrafts\Actions\PurgeExpiredAiDraftsAction;
use App\Modules\AiDrafts\Queries\AiDraftPurgeQuery;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\FakeMonotonicClock;

/*
| S8 A7 P-2: lock contention. Rows locked FOR UPDATE by another transaction (e.g. a confirm in progress) are
| skipped without waiting (SKIP LOCKED) and deleted by the next run once released. Needs committed rows, so it
| runs on extra connections to the same *_test database, outside RefreshDatabase; everything is removed after.
*/

const S8PL_AUX = 's8pl_aux';
const S8PL_HOLDER = 's8pl_holder';

beforeEach(function () {
    Artisan::call('migrate', ['--force' => true]);
    $base = config('database.connections.'.config('database.default'));
    expect($base['database'])->toEndWith('_test');
    foreach ([S8PL_AUX, S8PL_HOLDER] as $name) {
        config(["database.connections.{$name}" => array_merge($base, ['application_name' => $name])]);
        DB::purge($name);
    }
    s8plCleanup();
    $db = DB::connection(S8PL_HOLDER);
    $role = (int) $db->scalar("INSERT INTO roles (name) VALUES ('S8 P-2 role') RETURNING id");
    $this->userId = (string) $db->scalar(
        "INSERT INTO users (role_id, full_name, email, password_hash) VALUES (?, 'S8 P-2', ?, 'x') RETURNING id",
        [$role, 's8-p2-'.Str::random(8).'@example.test'],
    );
});

afterEach(function () {
    if (DB::connection(S8PL_HOLDER)->transactionLevel() > 0) {
        DB::connection(S8PL_HOLDER)->rollBack();
    }
    s8plCleanup();
    DB::disconnect(S8PL_AUX);
    DB::disconnect(S8PL_HOLDER);
});

function s8plCleanup(): void
{
    $db = DB::connection(S8PL_HOLDER);
    $db->statement("DELETE FROM ai_extractions WHERE user_id IN (SELECT id FROM users WHERE email LIKE 's8-p2-%')");
    $db->statement("DELETE FROM users WHERE email LIKE 's8-p2-%'");
    $db->statement("DELETE FROM roles WHERE name = 'S8 P-2 role'");
}

function s8plExpired(string $userId, int $minutes): string
{
    return (string) DB::connection(S8PL_HOLDER)->scalar(
        "INSERT INTO ai_extractions (user_id, input_mode, input_text, extracted_description, status, expires_at, nlp_model_version)
         VALUES (?, 'text', 'x', 'x', 'pending_review', now() - make_interval(mins => {$minutes}), 'v@1') RETURNING id",
        [$userId],
    );
}

function s8plLeft(string $userId): array
{
    return DB::connection(S8PL_HOLDER)->table('ai_extractions')->where('user_id', $userId)->pluck('id')->all();
}

it('NFR-017 P-2 rows locked by another transaction are skipped without waiting and deleted on the next run', function () {
    $ids = array_map(fn (int $m) => s8plExpired($this->userId, $m), [40, 30, 20, 10]);
    $holder = DB::connection(S8PL_HOLDER);
    $holder->beginTransaction();
    $holder->select('SELECT id FROM ai_extractions WHERE id IN (?, ?) FOR UPDATE', [$ids[0], $ids[2]]);
    $purge = new PurgeExpiredAiDraftsAction(new AiDraftPurgeQuery(S8PL_AUX), new FakeMonotonicClock);
    $started = microtime(true);

    $first = $purge->handle();

    expect($first)->toBe(2)
        ->and(microtime(true) - $started)->toBeLessThan(1.0)
        ->and(s8plLeft($this->userId))->toEqualCanonicalizing([$ids[0], $ids[2]]);

    $holder->rollBack();
    expect($purge->handle())->toBe(2)->and(s8plLeft($this->userId))->toBe([]);
})->group('NFR-017');
