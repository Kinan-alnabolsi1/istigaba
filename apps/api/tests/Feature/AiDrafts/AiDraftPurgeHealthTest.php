<?php

use App\Modules\AiDrafts\Actions\CheckAiDraftPurgeHealthAction;
use App\Modules\AiDrafts\Actions\PurgeExpiredAiDraftsAction;
use App\Modules\Identity\Models\Role;
use App\Support\Time\MonotonicClock;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Tests\Support\FakeMonotonicClock;

/*
| S8 A7: purge health check (R-MON) and the schedule (R-PURGE rev. 10 proposals), plan §3.10. Includes P-4.
| Ages use the database clock; inside the test transaction now() is fixed, so the ages are exact.
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    $this->citizen = userWithRole(Role::CITIZEN);
    app()->instance(MonotonicClock::class, new FakeMonotonicClock);
    Cache::forget('ai_drafts.purge.heartbeat');
});

function s8hDraft(string $userId, string $status, float $expiresAgo): string
{
    return (string) DB::scalar(
        "INSERT INTO ai_extractions (user_id, input_mode, input_text, extracted_description, status, expires_at, nlp_model_version)
         VALUES (?, 'text', 'H-secret', 'H-secret', ?::extraction_status, now() - make_interval(secs => {$expiresAgo} * 60), 'v@1') RETURNING id",
        [$userId, $status],
    );
}

function s8hHeartbeatMinutesAgo(float $minutes): void
{
    Cache::forever('ai_drafts.purge.heartbeat', [
        'completed_at' => (float) DB::scalar('SELECT EXTRACT(EPOCH FROM now())') - $minutes * 60,
        'deleted' => 0,
    ]);
}

// ---- R-MON ---------------------------------------------------------------------------------------

it('NFR-017 R-MON the level follows the worse of oldest-eligible age and heartbeat age', function (?float $oldest, ?float $heartbeat, string $level) {
    if ($oldest !== null) {
        s8hDraft($this->citizen->id, 'pending_review', $oldest);
    }
    if ($heartbeat !== null) {
        s8hHeartbeatMinutesAgo($heartbeat);
    }

    expect(app(CheckAiDraftPurgeHealthAction::class)->handle()->status)->toBe($level);
})->with([
    'all fresh' => [null, 1, 'OK'],
    'oldest just under 45' => [44.9, 1, 'OK'],
    'oldest 45' => [45, 1, 'WARNING'],
    'oldest 75' => [75, 1, 'CRITICAL'],
    'oldest 120' => [120, 1, 'BREACH'],
    'heartbeat 45' => [null, 45, 'WARNING'],
    'heartbeat 75' => [null, 75, 'CRITICAL'],
    'heartbeat very old, no rows' => [null, 500, 'CRITICAL'],
    'missing heartbeat counts as stale' => [null, null, 'CRITICAL'],
    'fresh heartbeat never hides a breached row' => [121, 0, 'BREACH'],
])->group('NFR-017');

it('NFR-017 P-4 after missed runs the backlog is CRITICAL, deleted oldest first, then OK', function () {
    foreach ([100, 80, 60, 40, 20, 1] as $minutes) {
        s8hDraft($this->citizen->id, 'edited', $minutes);
    }
    s8hHeartbeatMinutesAgo(95);
    expect(app(CheckAiDraftPurgeHealthAction::class)->handle()->status)->toBe('CRITICAL');

    app(PurgeExpiredAiDraftsAction::class)->handle();

    $after = app(CheckAiDraftPurgeHealthAction::class)->handle();
    expect($after->status)->toBe('OK')->and($after->eligibleCount)->toBe(0)->and(DB::table('ai_extractions')->pluck('id')->all())->toBe([]);
})->group('NFR-017');

it('NFR-017 P-4 a row past 120 minutes is BREACH until it is deleted, then OK', function () {
    s8hDraft($this->citizen->id, 'cancelled', 121);
    s8hHeartbeatMinutesAgo(1);
    expect(app(CheckAiDraftPurgeHealthAction::class)->handle()->status)->toBe('BREACH');

    app(PurgeExpiredAiDraftsAction::class)->handle();

    expect(app(CheckAiDraftPurgeHealthAction::class)->handle()->status)->toBe('OK');
})->group('NFR-017');

it('NFR-017 R-MON the health line carries status, ages and count only, at the level of the status', function (float $oldest, string $level) {
    s8hHeartbeatMinutesAgo(1);
    $id = s8hDraft($this->citizen->id, 'pending_review', $oldest);
    Log::spy();

    Artisan::call('ai-drafts:purge-health');

    Log::shouldHaveReceived($level)->withArgs(function (string $event, array $ctx = []) use ($id) {
        return $event === 'ai_drafts.purge.health'
            && array_keys($ctx) === ['status', 'oldest_eligible_age_s', 'heartbeat_age_s', 'eligible_count']
            && ! str_contains(json_encode($ctx) ?: '', $id);
    })->once();
})->with([
    'OK' => [1, 'info'],
    'WARNING' => [50, 'warning'],
    'CRITICAL' => [80, 'critical'],
    'BREACH' => [125, 'error'],
])->group('NFR-017');

// ---- Scheduling (R-PURGE rev. 10 proposals, approved) --------------------------------------------

it('NFR-017 the health check runs every 5 minutes and is registered before the purge, which runs every 30 minutes in the background with a 20-minute mutex', function () {
    $events = collect(app(Schedule::class)->events());
    $health = $events->search(fn ($e) => str_contains((string) $e->command, 'ai-drafts:purge-health'));
    $purge = $events->search(fn ($e) => str_contains((string) $e->command, 'ai-drafts:purge') && ! str_contains((string) $e->command, 'purge-health'));

    expect($health)->not->toBeFalse()->and($purge)->not->toBeFalse()
        ->and($health)->toBeLessThan($purge);
    $p = $events[$purge];
    $h = $events[$health];
    expect($p->expression)->toBe('*/30 * * * *')
        ->and($p->withoutOverlapping)->toBeTrue()
        ->and($p->expiresAt)->toBe(20)
        ->and($p->runInBackground)->toBeTrue()
        ->and($h->expression)->toBe('*/5 * * * *')
        ->and($h->withoutOverlapping)->toBeTrue();
})->group('NFR-017');
