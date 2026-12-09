<?php

use App\Modules\Identity\Models\Role;
use Database\Seeders\ReportTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Log\Events\MessageLogged;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

/*
| P10 (docs/plans/S5.md §2): SOS. An SOS is never anonymous (FR-009), so the dispatcher sees the reporter
| as on any identified report. What must hold: an Idempotency-Key never hands one citizen another citizen's
| report, and neither the key cache nor the logs keep the SOS body or coordinates (H6).
*/

uses(RefreshDatabase::class);

const P10_LAT = 33.5138;
const P10_LNG = 36.2765;

beforeEach(function () {
    Cache::flush();
    seedIdentity();
    $this->seed(ReportTypeSeeder::class);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->key = (string) Str::uuid();
});

function p10Sos(object $test, object $user, string $key): TestResponse
{
    return $test->withHeaders(bearer($user) + ['Idempotency-Key' => $key])
        ->postJson('/api/v1/me/reports/sos', ['location' => ['latitude' => P10_LAT, 'longitude' => P10_LNG]]);
}

it('P10 H1 FR-009 an SOS is identified to the dispatcher and the citizen response carries only the caller\'s own report', function () {
    $id = p10Sos($this, $this->citizen, $this->key)->assertCreated()
        ->assertJsonPath('is_anonymous', false)
        ->assertJsonMissingPath('reporter')->assertJsonMissingPath('reporter_id')->json('id');

    $this->withHeaders(bearer(userWithRole(Role::DISPATCHER)))->getJson("/api/v1/operations/reports/{$id}")
        ->assertOk()->assertJsonPath('reporter.is_anonymous', false)
        ->assertJsonPath('reporter.display_name', $this->citizen->full_name);
})->group('FR-006', 'FR-009', 'NFR-013');

it('P10 H1 D-10 a key reused by another citizen never returns the first citizen\'s report', function () {
    $firstId = p10Sos($this, $this->citizen, $this->key)->assertCreated()->json('id');
    $other = userWithRole(Role::CITIZEN);

    $response = $this->withHeaders(bearer($other) + ['Idempotency-Key' => $this->key])
        ->postJson('/api/v1/me/reports/sos', ['location' => null])->assertCreated();

    expect($response->json('id'))->not->toBe($firstId)
        ->and($response->getContent())->not->toContain($firstId)
        ->not->toContain($this->citizen->id)
        ->not->toContain((string) P10_LAT);
})->group('FR-006', 'NFR-013', 'D-10');

it('P10 H6 the idempotency cache and the logs keep no SOS body or coordinates, also when the insert fails', function () {
    $logged = [];
    Event::listen(MessageLogged::class, function (MessageLogged $e) use (&$logged): void {
        $context = array_map(fn ($v) => $v instanceof Throwable ? get_class($v).': '.$v->getMessage() : $v, $e->context);
        $logged[] = $e->message.' '.json_encode($context, JSON_UNESCAPED_UNICODE);
    });

    p10Sos($this, $this->citizen, $this->key)->assertCreated();
    DB::unprepared(<<<'SQL'
        CREATE FUNCTION p10_refuse_report() RETURNS trigger AS $$
        BEGIN RAISE EXCEPTION 'report store unavailable'; END $$ LANGUAGE plpgsql;
        CREATE TRIGGER p10_refuse_report BEFORE INSERT ON reports FOR EACH ROW EXECUTE FUNCTION p10_refuse_report();
        SQL);
    p10Sos($this, $this->citizen, (string) Str::uuid())->assertStatus(500)->assertJsonPath('code', 'internal_error');

    $store = Cache::store()->getStore();
    $cache = serialize((new ReflectionProperty($store, 'storage'))->getValue($store));
    expect($cache)->not->toContain((string) P10_LAT)->not->toContain((string) P10_LNG)->not->toContain('location');

    expect($logged)->not->toBe([]); // the 500 is reported, so the listener works
    $text = implode("\n", $logged);
    expect($text)->not->toContain((string) P10_LAT)->not->toContain((string) P10_LNG)
        ->not->toContain($this->citizen->phone);
})->group('FR-006', 'NFR-012', 'H6');
