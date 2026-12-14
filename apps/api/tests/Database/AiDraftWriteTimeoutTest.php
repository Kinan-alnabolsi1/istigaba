<?php

use App\Modules\AiDrafts\DTOs\NewAiDraftData;
use App\Modules\AiDrafts\Enums\InputMode;
use App\Modules\AiDrafts\Exceptions\AiComponentUnavailable;
use App\Modules\AiDrafts\Queries\AiDraftWriteQuery;
use App\Support\Time\Deadline;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;
use Tests\Support\FakeMonotonicClock;

/*
| S8 DB-TO integration tests D-1..D-10 on PostgreSQL 18 (plan §3.6 "DB-TO"). These need transactions that
| really COMMIT, so they run on extra connections to the same *_test database, outside RefreshDatabase.
| Every committed row, trigger and function is removed after each test.
*/

const S8_AUX = 's8_aux';
const S8_CHECK = 's8_check';

beforeEach(function () {
    Artisan::call('migrate', ['--force' => true]);
    $base = config('database.connections.'.config('database.default'));
    expect($base['database'])->toEndWith('_test');
    foreach ([S8_AUX, S8_CHECK] as $name) {
        config(["database.connections.{$name}" => array_merge($base, ['application_name' => $name])]);
        DB::purge($name);
    }
    s8dbDropFixtures();
    $role = (int) DB::connection(S8_CHECK)->scalar("INSERT INTO roles (name) VALUES ('S8 D-test role') RETURNING id");
    $this->userId = (string) DB::connection(S8_CHECK)->scalar(
        "INSERT INTO users (role_id, full_name, email, password_hash) VALUES (?, 'S8 D-test', ?, 'x') RETURNING id",
        [$role, 's8-dtest-'.Str::random(8).'@example.test'],
    );
    $this->clock = new FakeMonotonicClock;
});

afterEach(function () {
    s8dbDropFixtures();
    DB::disconnect(S8_AUX);
    DB::disconnect(S8_CHECK);
});

function s8dbDropFixtures(): void
{
    $db = DB::connection(S8_CHECK);
    $db->statement('DROP TRIGGER IF EXISTS s8_sleep_before ON ai_extractions');
    $db->statement('DROP TRIGGER IF EXISTS s8_sleep_commit ON ai_extractions');
    $db->statement('DROP FUNCTION IF EXISTS s8_sleep_before()');
    $db->statement('DROP FUNCTION IF EXISTS s8_sleep_commit()');
    $db->statement("DELETE FROM ai_extractions WHERE user_id IN (SELECT id FROM users WHERE email LIKE 's8-dtest-%')");
    $db->statement("DELETE FROM users WHERE email LIKE 's8-dtest-%'");
    $db->statement("DELETE FROM roles WHERE name = 'S8 D-test role'");
}

function s8dbSleepTrigger(string $kind, float $seconds): void
{
    $db = DB::connection(S8_CHECK);
    $function = $kind === 'before' ? 's8_sleep_before' : 's8_sleep_commit';
    $return = $kind === 'before' ? 'NEW' : 'NULL';
    $db->statement("CREATE FUNCTION {$function}() RETURNS trigger LANGUAGE plpgsql AS \$\$ BEGIN PERFORM pg_sleep({$seconds}); RETURN {$return}; END \$\$");
    $db->statement($kind === 'before'
        ? "CREATE TRIGGER {$function} BEFORE INSERT ON ai_extractions FOR EACH ROW EXECUTE FUNCTION {$function}()"
        : "CREATE CONSTRAINT TRIGGER {$function} AFTER INSERT ON ai_extractions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION {$function}()");
}

function s8dbNewDraft(string $userId): NewAiDraftData
{
    return new NewAiDraftData(
        id: (string) Str::uuid(),
        userId: $userId,
        inputMode: InputMode::Text,
        inputText: 'نص',
        extractedTypeId: null,
        extractedSeverity: null,
        extractedLocationText: null,
        extractedDescription: 'نص',
        isAnonymous: false,
        sttModelVersion: null,
        nlpModelVersion: 'v@1',
    );
}

function s8dbDeadline(FakeMonotonicClock $clock, int $remainingMs): Deadline
{
    return new Deadline($clock->nowNs() + $remainingMs * 1_000_000, $clock);
}

function s8dbRowExists(string $id): bool
{
    return DB::connection(S8_CHECK)->table('ai_extractions')->where('id', $id)->exists();
}

/** @return list<string> SQL of every statement the writer ran on the given connection */
function s8dbCapture(string $connection, Closure $run): array
{
    $sql = [];
    DB::connection($connection)->listen(function (QueryExecuted $q) use (&$sql) {
        $sql[] = $q->sql;
    });
    try {
        $run();
    } finally {
        DB::connection($connection)->flushQueryLog();
    }

    return $sql;
}

function s8dbFails(Closure $run): ?Throwable
{
    try {
        $run();
    } catch (Throwable $e) {
        return $e;
    }

    return null;
}

/** @return array<string, string> PDO settings for the helper processes (never printed) */
function s8dbProcessEnv(): array
{
    $c = config('database.connections.'.S8_CHECK);

    return [
        'S8_PG_DSN' => "pgsql:host={$c['host']};port={$c['port']};dbname={$c['database']};sslmode=disable",
        'S8_PG_USER' => (string) $c['username'],
        'S8_PG_PASS' => (string) $c['password'],
    ];
}

it('NFR-003 D-1 a fast insert and commit store one row with both SET LOCAL limits', function () {
    $draft = s8dbNewDraft($this->userId);

    $sql = s8dbCapture(S8_AUX, fn () => (new AiDraftWriteQuery(S8_AUX))->insert($draft, s8dbDeadline($this->clock, 15_000)));

    expect(s8dbRowExists($draft->id))->toBeTrue()
        ->and(array_values(array_filter($sql, fn (string $s) => str_starts_with($s, 'SET LOCAL'))))
        ->toBe(['SET LOCAL statement_timeout = 1500', 'SET LOCAL lock_timeout = 500']);
})->group('NFR-003');

it('NFR-003 D-2 an insert slower than statement_timeout is cancelled and rolled back', function () {
    s8dbSleepTrigger('before', 2.5);
    $draft = s8dbNewDraft($this->userId);
    $started = microtime(true);

    $e = s8dbFails(fn () => (new AiDraftWriteQuery(S8_AUX))->insert($draft, s8dbDeadline($this->clock, 15_000)));

    expect($e)->toBeInstanceOf(QueryException::class)
        ->and($e->getCode())->toBe('57014')
        ->and(microtime(true) - $started)->toBeLessThan(2.4)
        ->and(s8dbRowExists($draft->id))->toBeFalse();
})->group('NFR-003');

it('NFR-003 D-3 lock contention is cancelled within lock_timeout and rolled back', function () {
    $holder = DB::connection(S8_CHECK);
    $holder->beginTransaction();
    $holder->statement('LOCK TABLE ai_extractions IN SHARE MODE');
    $draft = s8dbNewDraft($this->userId);
    $started = microtime(true);

    try {
        $e = s8dbFails(fn () => (new AiDraftWriteQuery(S8_AUX))->insert($draft, s8dbDeadline($this->clock, 15_000)));
    } finally {
        $holder->rollBack();
    }

    expect($e)->toBeInstanceOf(QueryException::class)
        ->and($e->getCode())->toBe('55P03')
        ->and(microtime(true) - $started)->toBeLessThan(1.4)
        ->and(s8dbRowExists($draft->id))->toBeFalse();
})->group('NFR-003');

it('NFR-003 D-4 the draft write is a single data-modifying statement', function () {
    $sql = s8dbCapture(S8_AUX, fn () => (new AiDraftWriteQuery(S8_AUX))->insert(s8dbNewDraft($this->userId), s8dbDeadline($this->clock, 15_000)));

    $data = array_values(array_filter($sql, fn (string $s) => preg_match('/^\s*(insert|update|delete|merge)\b/i', $s) === 1));
    expect($data)->toHaveCount(1)->and($data[0])->toStartWith('INSERT INTO ai_extractions');
})->group('NFR-003');

it('NFR-003 D-5 D-6 commit-time work is not bounded by statement_timeout', function (int $remainingMs, float $commitSeconds) {
    s8dbSleepTrigger('commit', $commitSeconds);
    $draft = s8dbNewDraft($this->userId);
    $started = microtime(true);

    (new AiDraftWriteQuery(S8_AUX))->insert($draft, s8dbDeadline($this->clock, $remainingMs));

    expect(microtime(true) - $started)->toBeGreaterThanOrEqual($commitSeconds)
        ->and(s8dbRowExists($draft->id))->toBeTrue();
})->with([
    'D-5 statement_timeout 1500 ms, commit 2 s' => [15_000, 2.0],
    'D-6 statement_timeout 300 ms, commit 1 s' => [800, 1.0],
])->group('NFR-003');

it('NFR-003 D-7A a backend terminated during commit-time work leaves no row and the connection recovers', function () {
    s8dbSleepTrigger('commit', 4.0);
    $draft = s8dbNewDraft($this->userId);
    $terminator = Process::env(s8dbProcessEnv())
        ->start([PHP_BINARY, base_path('tests/Support/pg-terminate-after.php'), '1000', S8_AUX]);

    $e = s8dbFails(fn () => (new AiDraftWriteQuery(S8_AUX))->insert($draft, s8dbDeadline($this->clock, 15_000)));
    $result = $terminator->wait();

    expect(trim($result->output()))->toBe('1')
        ->and($e)->not->toBeNull()
        ->and($e)->not->toBeInstanceOf(AiComponentUnavailable::class)
        ->and(s8dbRowExists($draft->id))->toBeFalse();
    // D-10: usable again (Laravel reconnects), and no SET LOCAL value leaked into the session.
    expect(DB::connection(S8_AUX)->scalar('SELECT 1'))->toBe(1)
        ->and(DB::connection(S8_AUX)->scalar('SHOW statement_timeout'))->toBe('0');
})->group('NFR-003');

it('NFR-003 D-7B a client connection lost after COMMIT was sent leaves the draft fully committed or absent, never partial', function () {
    s8dbSleepTrigger('commit', 2.0);
    $relay = Process::start([PHP_BINARY, base_path('tests/Support/pg-relay.php'),
        (string) config('database.connections.'.S8_CHECK.'.host'), (string) config('database.connections.'.S8_CHECK.'.port'), '300']);
    $port = null;
    $waitUntil = microtime(true) + 10;
    while ($port === null && microtime(true) < $waitUntil) {
        if (preg_match('/ready:(\d+)/', $relay->latestOutput().$relay->output(), $m) === 1) {
            $port = $m[1];
        }
        usleep(20_000);
    }
    expect($port)->not->toBeNull();
    config(['database.connections.s8_relay' => array_merge(config('database.connections.'.S8_CHECK), [
        'port' => $port, 'sslmode' => 'disable', 'application_name' => 's8_relay',
    ])]);
    DB::purge('s8_relay');
    $draft = s8dbNewDraft($this->userId);
    $started = microtime(true);

    $e = s8dbFails(fn () => (new AiDraftWriteQuery('s8_relay'))->insert($draft, s8dbDeadline($this->clock, 15_000)));
    $relay->wait();
    // Give the backend time to finish the commit it was running.
    usleep((int) max(0, (3.0 - (microtime(true) - $started)) * 1_000_000));
    DB::disconnect('s8_relay');

    expect($e)->not->toBeNull();
    $row = DB::connection(S8_CHECK)->table('ai_extractions')->where('id', $draft->id)->first();
    if ($row !== null) {
        expect($row->input_text)->toBe('نص')
            ->and($row->extracted_description)->toBe('نص')
            ->and($row->status)->toBe('pending_review')
            ->and($row->nlp_model_version)->toBe('v@1')
            ->and($row->expires_at)->not->toBeNull();
    }
    // PostgreSQL docs: the backend "will probably finish the query before noticing the disconnection".
    expect($row)->not->toBeNull();
})->group('NFR-003');

it('NFR-003 D-8 D-9 with 500 ms or less remaining no transaction starts and statement_timeout is never set', function (int $remainingMs) {
    $draft = s8dbNewDraft($this->userId);

    $sql = s8dbCapture(S8_AUX, function () use ($draft, $remainingMs, &$e) {
        $e = s8dbFails(fn () => (new AiDraftWriteQuery(S8_AUX))->insert($draft, s8dbDeadline($this->clock, $remainingMs)));
    });

    expect($e)->toBeInstanceOf(AiComponentUnavailable::class)
        ->and($e->inferenceAttempted)->toBeTrue()
        ->and($sql)->toBe([])
        ->and(s8dbRowExists($draft->id))->toBeFalse();
})->with(['D-8 exactly 500 ms' => [500], 'D-9 below 500 ms' => [300], 'budget 99 ms' => [599]])->group('NFR-003');

it('NFR-003 D-10 after a cancelled write the session keeps its default timeouts', function () {
    s8dbSleepTrigger('before', 2.5);
    s8dbFails(fn () => (new AiDraftWriteQuery(S8_AUX))->insert(s8dbNewDraft($this->userId), s8dbDeadline($this->clock, 15_000)));

    expect(DB::connection(S8_AUX)->scalar('SELECT 1'))->toBe(1)
        ->and(DB::connection(S8_AUX)->scalar('SHOW statement_timeout'))->toBe('0')
        ->and(DB::connection(S8_AUX)->scalar('SHOW lock_timeout'))->toBe('0');
})->group('NFR-003');
