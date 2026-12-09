<?php

use App\Modules\Identity\Models\Role;
use App\Modules\Reporting\Enums\SeededReportType;
use App\Modules\Reporting\Events\ReportCreated;
use App\Modules\Reporting\Models\Report;
use Database\Seeders\ReportTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

const SOS_URL = '/api/v1/me/reports/sos';

/** @return array<string, string> */
function sosHeaders(object $user, ?string $key): array
{
    return bearer($user) + ($key === null ? [] : ['Idempotency-Key' => $key]);
}

/**
 * POST with a JSON object body: an empty PHP array is sent as `{}`, not `[]` (a JSON array is 400).
 *
 * @param  array<string, mixed>  $body
 * @param  array<string, string>  $headers
 */
function postSos(object $test, array $body, array $headers): TestResponse
{
    $server = ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'];
    foreach ($headers as $name => $value) {
        $server['HTTP_'.strtoupper(str_replace('-', '_', $name))] = $value;
    }

    return $test->call('POST', SOS_URL, [], [], [], $server, json_encode($body === [] ? new stdClass : $body, JSON_THROW_ON_ERROR));
}

beforeEach(function () {
    Cache::flush();
    seedIdentity();
    $this->seed(ReportTypeSeeder::class);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->sosTypeId = (int) DB::table('report_types')->where('name', SeededReportType::Sos->value)->value('id');
    $this->key = (string) Str::uuid();
    $this->location = ['latitude' => 33.5138, 'longitude' => 36.2765];
});

it('FR-006 creates an SOS report: 201, source sos, SOS type, received, critical, not anonymous, one timeline row', function () {
    Event::fake([ReportCreated::class]);

    $response = postSos($this, ['location' => $this->location], sosHeaders($this->citizen, $this->key))
        ->assertCreated()->assertMatchesContract()
        ->assertJsonPath('source', 'sos')->assertJsonPath('status', 'received')
        ->assertJsonPath('is_anonymous', false)->assertJsonPath('severity', 'critical')
        ->assertJsonPath('description', null)->assertJsonPath('location_text', null)
        ->assertJsonPath('location', $this->location)->assertJsonPath('attachments', [])
        ->assertJsonPath('report_type', ['id' => $this->sosTypeId, 'category' => 'طوارئ عامة', 'name' => 'SOS عام'])
        ->assertJsonCount(1, 'timeline')->assertJsonPath('timeline.0.status', 'received')
        ->assertJsonMissingPath('priority_score')->assertJsonMissingPath('reporter_id');

    $row = DB::table('reports')->where('id', $response->json('id'))->first();
    expect($row->reporter_id)->toBe($this->citizen->id)
        ->and($row->report_type_id)->toBe($this->sosTypeId)
        ->and($row->source)->toBe('sos')
        ->and($row->is_anonymous)->toBeFalse()
        ->and($row->severity)->toBe('critical')
        ->and($row->priority_score)->toBe('495.00')
        ->and($row->current_status)->toBe('received')
        ->and(DB::table('report_timeline')->where('report_id', $row->id)->whereNull('changed_by')->count())->toBe(1);
    Event::assertDispatched(ReportCreated::class, fn (ReportCreated $e) => $e->reportId === $row->id);
})->group('FR-006', 'FR-022');

it('FR-006 D-09 an SOS without a location is created with location null', function (array $body) {
    $response = postSos($this, $body, sosHeaders($this->citizen, $this->key))
        ->assertCreated()->assertMatchesContract()->assertJsonPath('location', null);

    expect(DB::table('reports')->where('id', $response->json('id'))->value('location'))->toBeNull();
})->with([
    'empty body' => [[]],
    'location null' => [['location' => null]],
])->group('FR-006');

it('FR-006 D-10 a replay with the same key returns the same report with 200 and creates nothing', function () {
    $first = postSos($this, ['location' => $this->location], sosHeaders($this->citizen, $this->key))->assertCreated();

    postSos($this, ['location' => $this->location], sosHeaders($this->citizen, $this->key))
        ->assertOk()->assertMatchesContract()->assertJsonPath('id', $first->json('id'));

    expect(DB::table('reports')->count())->toBe(1)
        ->and(DB::table('report_timeline')->count())->toBe(1);
})->group('FR-006', 'D-10');

it('FR-006 D-10 a replay with a different valid body returns the original report unchanged', function () {
    $first = postSos($this, ['location' => null], sosHeaders($this->citizen, $this->key))->assertCreated();

    postSos($this, ['location' => $this->location], sosHeaders($this->citizen, strtoupper($this->key)))
        ->assertOk()->assertJsonPath('id', $first->json('id'))->assertJsonPath('location', null);

    expect(DB::table('reports')->count())->toBe(1);
})->group('FR-006', 'D-10');

it('FR-006 D-10 a replay returns the report current state, also after closure', function () {
    $id = postSos($this, [], sosHeaders($this->citizen, $this->key))->assertCreated()->json('id');
    DB::table('reports')->where('id', $id)->update([
        'current_status' => 'closed', 'close_reason' => 'Handled on site.', 'closed_at' => now(),
    ]);

    postSos($this, [], sosHeaders($this->citizen, $this->key))
        ->assertOk()->assertMatchesContract()
        ->assertJsonPath('id', $id)->assertJsonPath('status', 'closed')->assertJsonPath('close_reason', 'Handled on site.');
})->group('FR-006', 'D-10');

it('FR-006 D-10 the same key from another citizen creates that citizen\'s own report', function () {
    $other = userWithRole(Role::CITIZEN);
    $first = postSos($this, ['location' => $this->location], sosHeaders($this->citizen, $this->key))->assertCreated();

    $second = postSos($this, [], sosHeaders($other, $this->key))->assertCreated();

    expect($second->json('id'))->not->toBe($first->json('id'))
        ->and(DB::table('reports')->where('id', $second->json('id'))->value('reporter_id'))->toBe($other->id)
        ->and($second->json('location'))->toBeNull();
})->group('FR-006', 'D-10');

it('FR-006 D-10 a key is forgotten after 24 hours', function () {
    $first = postSos($this, [], sosHeaders($this->citizen, $this->key))->assertCreated();

    $this->travel(24)->hours();
    $this->travel(1)->seconds();

    postSos($this, [], sosHeaders($this->citizen, $this->key))
        ->assertCreated()->assertJsonPath('id', fn (string $id) => $id !== $first->json('id'));
})->group('FR-006', 'D-10');

it('FR-006 D-10 a failed creation stores no key, and the retry with the same key creates the report', function () {
    $failOnce = true;
    Report::creating(function () use (&$failOnce): void {
        if ($failOnce) {
            $failOnce = false;
            throw new RuntimeException('simulated database failure');
        }
    });

    postSos($this, [], sosHeaders($this->citizen, $this->key))
        ->assertStatus(500)->assertJsonPath('code', 'internal_error');
    expect(DB::table('reports')->count())->toBe(0);

    postSos($this, [], sosHeaders($this->citizen, $this->key))->assertCreated();
    expect(DB::table('reports')->count())->toBe(1);
})->group('FR-006', 'D-10');

it('FR-006 D-10 a missing or non-UUID Idempotency-Key is 400 malformed_request and creates nothing', function (?string $key) {
    postSos($this, [], sosHeaders($this->citizen, $key))
        ->assertStatus(400)->assertMatchesContract()->assertJsonPath('code', 'malformed_request');

    expect(DB::table('reports')->count())->toBe(0);
})->with([
    'missing' => [null],
    'empty' => [''],
    'not a uuid' => ['sos-1'],
])->group('FR-006', 'D-10');

it('FR-006 FR-009 is_anonymous in the body is 422 anonymous_sos_not_allowed and creates nothing', function (mixed $value, string $locale, string $message) {
    postSos($this, ['is_anonymous' => $value], sosHeaders($this->citizen, $this->key) + ['Accept-Language' => $locale])
        ->assertUnprocessable()->assertMatchesContract()
        ->assertJsonPath('code', 'anonymous_sos_not_allowed')
        ->assertJsonPath('message', $message)
        ->assertJsonPath('errors.is_anonymous.0', $message);

    expect(DB::table('reports')->count())->toBe(0);
})->with([
    'true, en' => [true, 'en', 'An SOS report cannot be sent anonymously.'],
    'false, ar' => [false, 'ar', 'لا يمكن إرسال بلاغ SOS بهوية مخفية.'],
    'null, en' => [null, 'en', 'An SOS report cannot be sent anonymously.'],
])->group('FR-006', 'FR-009');

it('FR-006 rejects unknown fields and invalid coordinates with 422 validation_failed', function (array $body, string $field) {
    postSos($this, $body, sosHeaders($this->citizen, $this->key))
        ->assertUnprocessable()->assertMatchesContract()
        ->assertJsonPath('code', 'validation_failed')->assertJsonValidationErrors([$field]);

    expect(DB::table('reports')->count())->toBe(0);
})->with([
    'unknown field' => [['description' => 'help'], 'description'],
    'type chosen by client' => [['report_type_id' => 1], 'report_type_id'],
    'latitude out of range' => [['location' => ['latitude' => 91, 'longitude' => 36.2]], 'location.latitude'],
    'longitude as string' => [['location' => ['latitude' => 33.5, 'longitude' => '36.2']], 'location.longitude'],
    'empty location object' => [['location' => []], 'location'],
    'extra location field' => [['location' => ['latitude' => 33.5, 'longitude' => 36.2, 'accuracy' => 5]], 'location'],
])->group('FR-006');

it('FR-006 a body that is not a JSON object is 400 malformed_request', function (string $raw) {
    $this->call('POST', SOS_URL, [], [], [], $this->transformHeadersToServerVars(sosHeaders($this->citizen, $this->key) + [
        'Content-Type' => 'application/json', 'Accept' => 'application/json',
    ]), $raw)->assertStatus(400)->assertJsonPath('code', 'malformed_request');

    expect(DB::table('reports')->count())->toBe(0);
})->with([
    'invalid json' => ['{"location":'],
    'json array' => ['[]'],
    'empty' => [''],
])->group('FR-006');

it('FR-006 NFR-007 only a Citizen can send an SOS', function (string $role) {
    postSos($this, [], sosHeaders(userWithRole($role), $this->key))
        ->assertForbidden()->assertMatchesContract()->assertJsonPath('code', 'forbidden');
    postSos($this, [], ['Idempotency-Key' => $this->key])
        ->assertUnauthorized()->assertJsonPath('code', 'unauthenticated');

    expect(DB::table('reports')->count())->toBe(0);
})->with([Role::DISPATCHER, Role::FIELD_UNIT_REPRESENTATIVE, Role::SYSTEM_ADMINISTRATOR])->group('FR-006', 'NFR-007');

it('FR-006 NFR-011 the 4th new SOS in a minute and the 11th in an hour are 429 with Retry-After', function () {
    foreach (range(1, 3) as $_) {
        postSos($this, [], sosHeaders($this->citizen, (string) Str::uuid()))->assertCreated();
    }
    postSos($this, [], sosHeaders($this->citizen, (string) Str::uuid()))
        ->assertStatus(429)->assertMatchesContract()->assertJsonPath('code', 'rate_limited')->assertHeader('Retry-After');

    foreach (range(1, 3) as $minute) {
        $this->travel(61)->seconds();
        foreach (range(1, $minute === 3 ? 1 : 3) as $_) {
            postSos($this, [], sosHeaders($this->citizen, (string) Str::uuid()))->assertCreated();
        }
    }
    expect(DB::table('reports')->count())->toBe(10);
    $this->travel(61)->seconds();
    postSos($this, [], sosHeaders($this->citizen, (string) Str::uuid()))
        ->assertStatus(429)->assertJsonPath('code', 'rate_limited')->assertHeader('Retry-After');
})->group('FR-006', 'NFR-011');

it('FR-006 NFR-011 D-10 replays do not consume the SOS quota', function () {
    $keys = [(string) Str::uuid(), (string) Str::uuid(), (string) Str::uuid()];
    foreach ($keys as $key) {
        postSos($this, [], sosHeaders($this->citizen, $key))->assertCreated();
    }
    foreach ([...$keys, ...$keys] as $key) {
        postSos($this, [], sosHeaders($this->citizen, $key))->assertOk();
    }

    postSos($this, [], sosHeaders($this->citizen, (string) Str::uuid()))->assertStatus(429);
    expect(DB::table('reports')->count())->toBe(3);
})->group('FR-006', 'NFR-011', 'D-10');

it('FR-006 a hand-renamed SOS type is a server error, never another type', function () {
    DB::table('report_types')->where('id', $this->sosTypeId)->update(['name' => 'SOS renamed']);

    postSos($this, [], sosHeaders($this->citizen, $this->key))
        ->assertStatus(500)->assertJsonPath('code', 'internal_error');

    expect(DB::table('reports')->count())->toBe(0);
})->group('FR-006');

it('FR-006 D-25 the SOS type stays out of the manual report types', function () {
    $this->getJson('/api/v1/report-types', bearer($this->citizen))
        ->assertOk()->assertJsonMissing(['name' => SeededReportType::Sos->value]);
})->group('FR-006', 'D-25');
