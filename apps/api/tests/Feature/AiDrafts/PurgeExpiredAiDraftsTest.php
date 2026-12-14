<?php

use App\Modules\AiDrafts\Actions\PurgeExpiredAiDraftsAction;
use App\Modules\Identity\Models\Role;
use App\Support\Time\MonotonicClock;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Tests\Support\FakeMonotonicClock;

/*
| S8 A7: draft purge (R-PURGE), plan §3.10. Tests P-1, P-3, P-5; P-4 and the health levels are in
| AiDraftPurgeHealthTest.php; P-2 (lock contention) needs committed rows: tests/Database/AiDraftPurgeLockTest.php.
| P-6 (capacity on a production-class database) belongs to S8b (B10).
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->clock = new FakeMonotonicClock;
    app()->instance(MonotonicClock::class, $this->clock);
    Cache::forget('ai_drafts.purge.heartbeat');
});

/** A draft whose expires_at is `$expiresAgo` minutes in the past (negative: in the future). */
function s8pDraft(string $userId, string $status, ?float $expiresAgo): string
{
    $expires = $expiresAgo === null ? 'NULL' : "now() - make_interval(secs => {$expiresAgo} * 60)";

    return (string) DB::scalar(
        "INSERT INTO ai_extractions (user_id, input_mode, input_text, extracted_description, status, expires_at, nlp_model_version)
         VALUES (?, 'text', 'P-secret', 'P-secret', ?::extraction_status, {$expires}, 'v@1') RETURNING id",
        [$userId, $status],
    );
}

function s8pRemaining(): array
{
    return DB::table('ai_extractions')->pluck('id')->all();
}

// ---- R-PURGE -------------------------------------------------------------------------------------

it('NFR-017 P-1 purge deletes exactly the expired non-confirmed drafts across at least three batches', function () {
    config(['ai.purge.batch_size' => 2]);
    $expired = [
        s8pDraft($this->citizen->id, 'pending_review', 10),
        s8pDraft($this->citizen->id, 'edited', 20),
        s8pDraft($this->citizen->id, 'cancelled', 30),
        s8pDraft($this->citizen->id, 'pending_review', 40),
        s8pDraft($this->citizen->id, 'cancelled', 0),
    ];
    $kept = [
        s8pDraft($this->citizen->id, 'pending_review', -5),
        s8pDraft($this->citizen->id, 'edited', -600),
        s8pDraft($this->citizen->id, 'confirmed', null),
    ];
    $deletes = 0;
    DB::listen(function (QueryExecuted $q) use (&$deletes) {
        if (str_starts_with($q->sql, 'DELETE FROM ai_extractions')) {
            $deletes++;
        }
    });

    $deleted = app(PurgeExpiredAiDraftsAction::class)->handle();

    expect($deleted)->toBe(5)
        ->and($deletes)->toBeGreaterThanOrEqual(3)
        ->and(s8pRemaining())->toEqualCanonicalizing($kept);
})->group('NFR-017', 'FR-016');

it('NFR-017 purge selects the oldest expiry first', function () {
    config(['ai.purge.batch_size' => 1, 'ai.purge.run_budget_seconds' => 1]);
    $newer = s8pDraft($this->citizen->id, 'pending_review', 5);
    $oldest = s8pDraft($this->citizen->id, 'pending_review', 90);
    $this->clock->advanceMs(0);
    DB::listen(fn (QueryExecuted $q) => str_starts_with($q->sql, 'DELETE FROM ai_extractions') ? $this->clock->advanceMs(2_000) : null);

    app(PurgeExpiredAiDraftsAction::class)->handle();

    expect(s8pRemaining())->toBe([$newer])->not->toContain($oldest);
})->group('NFR-017');

it('NFR-017 a confirmed draft is never purged, even with a stale expires_at', function () {
    $confirmed = s8pDraft($this->citizen->id, 'confirmed', null);
    DB::table('ai_extractions')->where('id', $confirmed)->update(['expires_at' => DB::raw("now() - interval '10 days'")]);

    app(PurgeExpiredAiDraftsAction::class)->handle();

    expect(s8pRemaining())->toBe([$confirmed]);
})->group('NFR-017');

it('NFR-017 P-3 a failure after some batches keeps the committed ones, writes no heartbeat and a re-run finishes', function () {
    Log::spy();
    config(['ai.purge.batch_size' => 2]);
    foreach (range(1, 6) as $i) {
        s8pDraft($this->citizen->id, 'pending_review', $i);
    }
    $calls = 0;
    DB::listen(function (QueryExecuted $q) use (&$calls) {
        if (str_starts_with($q->sql, 'DELETE FROM ai_extractions') && ++$calls === 2) {
            throw new RuntimeException('disk full');
        }
    });

    expect(fn () => app(PurgeExpiredAiDraftsAction::class)->handle())->toThrow(RuntimeException::class);

    expect(count(s8pRemaining()))->toBe(4) // batch 1 committed, batch 2 rolled back as a whole
        ->and(Cache::get('ai_drafts.purge.heartbeat'))->toBeNull();
    Log::shouldHaveReceived('error')->withArgs(fn (string $event, array $ctx = []) => $event === 'ai_drafts.purge.failed'
        && ! str_contains(json_encode($ctx) ?: '', 'P-secret'))->once();

    $calls = 100;
    expect(app(PurgeExpiredAiDraftsAction::class)->handle())->toBe(4)
        ->and(s8pRemaining())->toBe([])
        ->and(Cache::get('ai_drafts.purge.heartbeat'))->not->toBeNull();
})->group('NFR-017');

it('NFR-017 P-5 a run stops between batches at its 10-minute budget and leaves the rest for the next run', function () {
    config(['ai.purge.batch_size' => 1]);
    foreach (range(1, 5) as $i) {
        s8pDraft($this->citizen->id, 'cancelled', $i);
    }
    DB::listen(fn (QueryExecuted $q) => str_starts_with($q->sql, 'DELETE FROM ai_extractions') ? $this->clock->advanceMs(300_000) : null);

    expect(app(PurgeExpiredAiDraftsAction::class)->handle())->toBe(2)
        ->and(count(s8pRemaining()))->toBe(3)
        ->and(Cache::get('ai_drafts.purge.heartbeat')['deleted'])->toBe(2);
})->group('NFR-017');

it('NFR-017 each purge batch carries its own statement timeout', function () {
    config(['ai.purge.batch_statement_timeout_ms' => 60_000]);
    s8pDraft($this->citizen->id, 'cancelled', 1);
    $sets = [];
    DB::listen(function (QueryExecuted $q) use (&$sets) {
        if (str_starts_with($q->sql, 'SET LOCAL')) {
            $sets[] = $q->sql;
        }
    });

    app(PurgeExpiredAiDraftsAction::class)->handle();

    expect($sets)->toBe(['SET LOCAL statement_timeout = 60000']);
})->group('NFR-017');

it('NFR-017 H6 the purge logs counts only, never ids or text', function () {
    $logged = [];
    Log::listen(function ($m) use (&$logged) {
        $logged[] = json_encode([$m->message, $m->context]);
    });
    $id = s8pDraft($this->citizen->id, 'cancelled', 1);

    Artisan::call('ai-drafts:purge');

    expect(implode("\n", $logged))->toContain('ai_drafts.purge.completed')->not->toContain($id)->not->toContain('P-secret');
})->group('NFR-017', 'NFR-012');
