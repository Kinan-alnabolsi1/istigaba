<?php

use App\Modules\AiDrafts\Quota\AiDraftQuota;
use App\Modules\Identity\Models\Role;
use App\Modules\Reporting\Enums\SeededReportType;
use App\Modules\Reporting\Events\ReportCreated;
use App\Modules\Reporting\Models\ReportTimeline;
use Database\Seeders\ReportTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use MatanYadaev\EloquentSpatial\Enums\Srid;
use MatanYadaev\EloquentSpatial\Objects\Point;

uses(RefreshDatabase::class);

const MANUAL_REPORT_URL = '/api/v1/me/reports';

beforeEach(function () {
    seedIdentity();
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->reportTypeId = (int) DB::table('report_types')->insertGetId([
        'category' => 'الطوارئ المدنية', 'name' => 'حريق', 'responsible_authority' => 'الدفاع المدني',
    ]);
    $this->body = ['report_type_id' => $this->reportTypeId, 'description' => 'Smoke at the incident site.'];
});

it('FR-007 FR-009 persists the authenticated owner and returns a citizen-only report', function (?bool $anonymous) {
    $body = $anonymous === null ? $this->body : $this->body + ['is_anonymous' => $anonymous];
    $response = $this->postJson(MANUAL_REPORT_URL, $body, bearer($this->citizen))
        ->assertCreated()->assertMatchesContract()
        ->assertJsonPath('is_anonymous', $anonymous ?? false)
        ->assertJsonPath('source', 'manual')->assertJsonPath('status', 'received')
        ->assertJsonPath('description', $body['description'])->assertJsonPath('location', null)
        ->assertJsonPath('severity', null)->assertJsonPath('attachments', [])
        ->assertJsonPath('report_type', ['id' => $this->reportTypeId, 'category' => 'الطوارئ المدنية', 'name' => 'حريق'])
        ->assertJsonMissingPath('reporter_id')->assertJsonMissingPath('reporter')
        ->assertJsonMissingPath('priority_score')->assertJsonMissingPath('assignment')
        ->assertJsonCount(1, 'timeline')->assertJsonPath('timeline.0.status', 'received')
        ->assertJsonMissingPath('timeline.0.changed_by')->assertJsonMissingPath('timeline.0.note');

    $id = $response->json('id');
    $this->assertDatabaseCount('reports', 1)->assertDatabaseCount('report_timeline', 1)
        ->assertDatabaseCount('report_attachments', 0)->assertDatabaseCount('audit_logs', 0)
        ->assertDatabaseHas('reports', [
            'id' => $id, 'reporter_id' => $this->citizen->id, 'report_type_id' => $this->reportTypeId,
            'is_anonymous' => $anonymous ?? false, 'description' => $body['description'], 'source' => 'manual',
            'current_status' => 'received', 'location' => null, 'severity' => null, 'administrative_area' => null,
        ])->assertDatabaseHas('report_timeline', ['report_id' => $id, 'status' => 'received', 'changed_by' => null, 'note' => null]);
    expect(strtotime($response->json('timeline.0.changed_at')))->toBe(strtotime((string) DB::table('report_timeline')->where('report_id', $id)->value('changed_at')));
})->with(['omitted' => [null], 'identified' => [false], 'anonymous' => [true]])
    ->group('FR-007', 'FR-008', 'FR-009', 'NFR-010', 'NFR-012', 'NFR-013');

it('FR-007 stores the explicit incident location as WGS84 without depending on AI', function () {
    Http::preventStrayRequests();
    $this->citizen->update(['last_known_location' => new Point(10, 20, Srid::WGS84)]);
    $location = ['latitude' => 33.5138, 'longitude' => 36.2765];
    $response = $this->postJson(MANUAL_REPORT_URL, $this->body + [
        'location' => $location, 'location_text' => 'Incident address', 'is_anonymous' => true,
    ], bearer($this->citizen))->assertCreated()->assertMatchesContract()
        ->assertJsonPath('location', $location)->assertJsonPath('location_text', 'Incident address');

    $row = DB::table('reports')->where('id', $response->json('id'))
        ->selectRaw('ST_SRID(location::geometry) AS srid, ST_X(location::geometry) AS longitude, ST_Y(location::geometry) AS latitude')->first();
    expect($row->srid)->toBe(4326)->and($row->longitude)->toBe($location['longitude'])->and($row->latitude)->toBe($location['latitude']);
    Http::assertNothingSent();
})->group('FR-007', 'FR-009', 'NFR-012', 'NFR-020');

it('FR-007 NFR-007 requires a Citizen JWT', function (?string $role) {
    $headers = $role === null ? [] : bearer(userWithRole($role));
    $this->postJson(MANUAL_REPORT_URL, $this->body, $headers)->assertStatus($role === null ? 401 : 403)
        ->assertJsonPath('code', $role === null ? 'unauthenticated' : 'forbidden')->assertMatchesContract();
    $this->assertDatabaseCount('reports', 0);
})->with([null, Role::DISPATCHER, Role::FIELD_UNIT_REPRESENTATIVE, Role::SYSTEM_ADMINISTRATOR])
    ->group('FR-007', 'NFR-006', 'NFR-007');

it('NFR-006 denies a Citizen token after the account is deactivated', function () {
    $headers = bearer($this->citizen);
    $this->citizen->update(['is_active' => false]);

    $this->postJson(MANUAL_REPORT_URL, $this->body, $headers)->assertUnauthorized()
        ->assertJsonPath('code', 'unauthenticated')->assertMatchesContract();
    $this->assertDatabaseCount('reports', 0);
})->group('FR-007', 'NFR-006', 'NFR-007');

it('FR-009 rejects caller-controlled identity, lifecycle data and attachments', function (string $field) {
    $this->postJson(MANUAL_REPORT_URL, $this->body + [$field => 'caller-controlled'], bearer($this->citizen))
        ->assertUnprocessable()->assertJsonValidationErrors($field)->assertMatchesContract();
    $this->assertDatabaseCount('reports', 0)->assertDatabaseCount('report_timeline', 0);
})->with(['id', 'reporter_id', 'user_id', 'source', 'status', 'current_status', 'severity', 'priority_score', 'attachments', 'attachments[]'])
    ->group('FR-007', 'FR-009', 'NFR-007', 'NFR-012', 'NFR-013');

it('FR-007 validates JSON values and incident position', function (array $changes, string $field) {
    $this->postJson(MANUAL_REPORT_URL, array_replace($this->body, $changes), bearer($this->citizen))
        ->assertUnprocessable()->assertJsonValidationErrors($field)->assertMatchesContract();
    $this->assertDatabaseCount('reports', 0);
})->with([
    'whitespace description' => [['description' => '   '], 'description'],
    'string type ID' => [['report_type_id' => '1'], 'report_type_id'],
    'invalid type' => [['report_type_id' => 2147483648], 'report_type_id'],
    'string Boolean' => [['is_anonymous' => '1'], 'is_anonymous'],
    'null Boolean' => [['is_anonymous' => null], 'is_anonymous'],
    'empty location' => [['location' => (object) []], 'location'],
    'location missing coordinate' => [['location' => ['latitude' => 33]], 'location'],
    'invalid latitude' => [['location' => ['latitude' => 91, 'longitude' => 36]], 'location.latitude'],
    'invalid longitude' => [['location' => ['latitude' => 33, 'longitude' => 181]], 'location.longitude'],
    'string coordinate' => [['location' => ['latitude' => '33', 'longitude' => 36]], 'location.latitude'],
    'unknown location key' => [['location' => ['latitude' => 33, 'longitude' => 36, 'user_id' => 1]], 'location.user_id'],
    'long location text' => [['location_text' => str_repeat('a', 256)], 'location_text'],
    'numbered object field' => [[0 => 'unexpected'], 'body'],
    'NUL in description' => [['description' => "Smoke\0here"], 'description'],
    'description over 4000 characters' => [['description' => str_repeat('د', 4001)], 'description'],
])->group('FR-007', 'FR-008', 'FR-009', 'NFR-012');

it('FR-008 rejects absent, unknown and SOS type IDs with a localized field error', function () {
    $sos = SeededReportType::Sos;
    $sosId = (int) DB::table('report_types')->insertGetId([
        'name' => $sos->value, 'category' => $sos->category(), 'responsible_authority' => $sos->authority(),
    ]);
    $headers = bearer($this->citizen);
    $this->postJson(MANUAL_REPORT_URL.'?report_type_id='.$this->reportTypeId, ['is_anonymous' => false], $headers)
        ->assertUnprocessable()->assertJsonValidationErrors(['report_type_id', 'description'])->assertMatchesContract();
    $this->postJson(MANUAL_REPORT_URL, array_replace($this->body, ['report_type_id' => -1]), $headers)
        ->assertUnprocessable()->assertJsonPath('code', 'validation_failed')->assertJsonValidationErrors('report_type_id')->assertMatchesContract();
    $body = array_replace($this->body, ['report_type_id' => $sosId]);
    $messages = [];
    foreach (['ar', 'en'] as $language) {
        $messages[] = $this->postJson(MANUAL_REPORT_URL, $body, $headers + ['Accept-Language' => $language])
            ->assertUnprocessable()->assertJsonPath('code', 'sos_type_not_allowed')->assertJsonValidationErrors('report_type_id')
            ->assertMatchesContract()->json('message');
    }
    expect($messages[0])->not->toBe($messages[1]);
    $this->assertDatabaseCount('reports', 0);
})->group('FR-007', 'FR-008', 'NFR-022');

it('FR-007 rejects malformed JSON and limits A03 to JSON bodies', function (string $content, string $type) {
    $this->call('POST', MANUAL_REPORT_URL, [], [], [], [
        'CONTENT_TYPE' => $type, 'HTTP_ACCEPT' => 'application/json', 'HTTP_AUTHORIZATION' => bearer($this->citizen)['Authorization'],
    ], $content)->assertBadRequest()->assertJsonPath('code', 'malformed_request')->assertMatchesContract();
    $this->assertDatabaseCount('reports', 0);
})->with([['{"description":', 'application/json'], ['null', 'application/json'], ['[]', 'application/json'], ['x=1', 'application/x-www-form-urlencoded']])
    ->group('FR-007', 'NFR-007');

it('FR-007 emits an identity-free internal event only after the surrounding transaction commits', function () {
    $events = [];
    Event::listen(ReportCreated::class, function (ReportCreated $event) use (&$events): void {
        $events[] = get_object_vars($event);
    });
    DB::beginTransaction();
    $rolledBack = $this->postJson(MANUAL_REPORT_URL, $this->body, bearer($this->citizen))->assertCreated()->assertMatchesContract()->json('id');
    expect($events)->toBe([]);
    DB::rollBack();
    expect($events)->toBe([]);
    $this->assertDatabaseMissing('reports', ['id' => $rolledBack]);

    DB::beginTransaction();
    $committed = $this->postJson(MANUAL_REPORT_URL, $this->body + ['is_anonymous' => true], bearer($this->citizen))
        ->assertCreated()->assertMatchesContract()->json('id');
    expect($events)->toBe([]);
    DB::commit();
    expect($events)->toBe([['reportId' => $committed]]);
})->group('FR-007', 'FR-009', 'NFR-010', 'NFR-013');

it('FR-007 rolls back the inserted report and emits no event when the timeline write fails', function () {
    Event::fake([ReportCreated::class]);
    ReportTimeline::creating(static function (): never {
        throw new RuntimeException('Simulated timeline write failure.');
    });
    $this->postJson(MANUAL_REPORT_URL, $this->body, bearer($this->citizen))
        ->assertInternalServerError()->assertJsonPath('code', 'internal_error')->assertMatchesContract();
    $this->assertDatabaseCount('reports', 0)->assertDatabaseCount('report_timeline', 0);
    Event::assertNotDispatched(ReportCreated::class);
})->group('FR-007', 'NFR-010');

it('NFR-011 shares one account limit across manual, AI and SOS, and exempts SOS replays', function () {
    $this->seed(ReportTypeSeeder::class);
    config(['rate-limits.report.per_hour' => 3]);
    $headers = bearer($this->citizen);
    $sos = $headers + ['Idempotency-Key' => (string) Str::uuid()];
    $this->postJson(MANUAL_REPORT_URL, $this->body, $headers)->assertCreated();
    $quota = app(AiDraftQuota::class);
    $quota->run($this->citizen->id, fn () => 'processed');
    $this->postJson('/api/v1/me/reports/sos', ['location' => null], $sos)->assertCreated();
    $this->postJson('/api/v1/me/reports/sos', ['location' => null], $sos)->assertOk();
    $this->postJson(MANUAL_REPORT_URL, $this->body, $headers)->assertTooManyRequests();
    $this->postJson('/api/v1/me/reports/sos', ['location' => null], $headers + [
        'Idempotency-Key' => (string) Str::uuid(),
    ])->assertTooManyRequests();
    expect(fn () => $quota->run($this->citizen->id, fn () => 'blocked'))
        ->toThrow(ThrottleRequestsException::class);
    expect($quota->used($this->citizen->id))->toBe(3);
})->group('FR-006', 'FR-007', 'FR-013', 'NFR-011');

it('NFR-011 enforces independent configurable hourly and daily limits per Citizen', function () {
    expect(config('rate-limits.report.per_hour'))->toBe(15)
        ->and(config('rate-limits.report.per_day'))->toBe(45);
    config(['rate-limits.report.per_hour' => 1, 'rate-limits.report.per_day' => 2]);
    $this->freezeSecond();

    $this->postJson(MANUAL_REPORT_URL, $this->body, bearer($this->citizen))->assertCreated()->assertMatchesContract();
    $this->postJson(MANUAL_REPORT_URL, $this->body, bearer($this->citizen))->assertTooManyRequests()
        ->assertHeader('Retry-After', '3600')->assertJsonPath('code', 'rate_limited')->assertMatchesContract();
    $this->postJson(MANUAL_REPORT_URL, $this->body, bearer(userWithRole(Role::CITIZEN)))->assertCreated()->assertMatchesContract();

    $this->travel(1)->hours();
    $this->postJson(MANUAL_REPORT_URL, $this->body, bearer($this->citizen))->assertCreated()->assertMatchesContract();
    $this->travel(1)->hours();
    $this->postJson(MANUAL_REPORT_URL, $this->body, bearer($this->citizen))->assertTooManyRequests()
        ->assertHeader('Retry-After', (string) (22 * 3600))->assertJsonPath('code', 'rate_limited')->assertMatchesContract();
    $this->assertDatabaseCount('reports', 3);

    $this->travel(22)->hours();
    $this->postJson(MANUAL_REPORT_URL, $this->body, bearer($this->citizen))->assertCreated()->assertMatchesContract();
    $this->assertDatabaseCount('reports', 4);
})->group('FR-007', 'NFR-011');

it('FR-007 accepts a description of 4000 characters after trimming and stores it trimmed (S6-D2)', function () {
    $this->postJson(MANUAL_REPORT_URL, array_replace($this->body, ['description' => '  '.str_repeat('د', 4000).'  ']), bearer($this->citizen))
        ->assertCreated()->assertMatchesContract();

    expect(DB::table('reports')->value('description'))->toBe(str_repeat('د', 4000));
})->group('FR-007');
