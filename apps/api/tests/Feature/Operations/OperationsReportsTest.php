<?php

use App\Modules\Identity\Models\Role;
use App\Modules\Identity\Models\User;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

function a08Report(User $owner, int $typeId, array $attributes = []): string
{
    $id = (string) Str::uuid();
    $location = $attributes['point'] ?? null;
    unset($attributes['point']);
    DB::table('reports')->insert($attributes + [
        'id' => $id, 'reporter_id' => $owner->id, 'report_type_id' => $typeId, 'source' => 'manual',
        'is_anonymous' => false, 'description' => 'Report body', 'current_status' => 'received',
        'created_at' => now(), 'updated_at' => now(),
    ]);
    if ($location !== null) {
        DB::update('UPDATE reports SET location = ST_SetSRID(ST_MakePoint(?, ?), 4326)::geography WHERE id = ?', [$location[1], $location[0], $id]);
    }
    DB::table('report_timeline')->insert(['report_id' => $id, 'status' => 'received', 'changed_at' => $attributes['created_at'] ?? now()]);

    return $id;
}

function a08RawGet(string $path, string $query, User $user): TestResponse
{
    $request = Request::create($path, 'GET', server: ['HTTP_AUTHORIZATION' => 'Bearer '.accessTokenFor($user), 'HTTP_ACCEPT' => 'application/json']);
    $request->server->set('QUERY_STRING', $query);

    return TestResponse::fromBaseResponse(app(Kernel::class)->handle($request));
}

beforeEach(function () {
    seedIdentity();
    $this->dispatcher = userWithRole(Role::DISPATCHER);
    $this->citizen = userWithRole(Role::CITIZEN, ['full_name' => 'Hidden Citizen', 'phone' => '+963900000001']);
    $this->fire = (int) DB::table('report_types')->insertGetId(['category' => 'الطوارئ المدنية', 'name' => 'حريق', 'responsible_authority' => 'الدفاع المدني']);
    $this->theft = (int) DB::table('report_types')->insertGetId(['category' => 'البلاغات الأمنية', 'name' => 'سرقة', 'responsible_authority' => 'الشرطة']);
});

it('FR-022 orders the queue by score, then unclassified oldest first, then closed reports last', function () {
    $low = a08Report($this->citizen, $this->fire, ['priority_score' => 185, 'severity' => 'low', 'created_at' => now()->subHours(5)]);
    $high = a08Report($this->citizen, $this->theft, ['priority_score' => 420, 'severity' => 'critical', 'created_at' => now()->subHour()]);
    $newUnclassified = a08Report($this->citizen, $this->fire, ['created_at' => now()->subMinutes(5)]);
    $oldUnclassified = a08Report($this->citizen, $this->fire, ['created_at' => now()->subDay()]);
    $closed = a08Report($this->citizen, $this->fire, ['priority_score' => 490, 'current_status' => 'closed', 'closed_at' => now(), 'created_at' => now()->subDays(2)]);

    $ids = array_column($this->getJson('/api/v1/operations/reports', bearer($this->dispatcher))
        ->assertOk()->assertMatchesContract()->assertJsonPath('meta.total', 5)->json('data'), 'id');
    expect($ids)->toBe([$high, $low, $oldUnclassified, $newUnclassified, $closed]);

    $newest = array_column($this->getJson('/api/v1/operations/reports?sort=-created_at', bearer($this->dispatcher))->json('data'), 'id');
    expect($newest[0])->toBe($newUnclassified);
})->group('FR-022', 'FR-019');

it('FR-009 H1 shows the fixed anonymous reporter and the identified reporter name only', function () {
    $anonymous = a08Report($this->citizen, $this->fire, ['is_anonymous' => true, 'created_at' => now()->subMinute()]);
    a08Report($this->citizen, $this->fire);

    $response = $this->getJson('/api/v1/operations/reports?sort=created_at', bearer($this->dispatcher))->assertOk()->assertMatchesContract();
    expect($response->json('data.0.id'))->toBe($anonymous)
        ->and($response->json('data.0.reporter'))->toBe(['is_anonymous' => true, 'display_name' => 'Anonymous Reporter'])
        ->and($response->json('data.1.reporter'))->toBe(['is_anonymous' => false, 'display_name' => 'Hidden Citizen', 'phone' => '+963900000001'])
        ->and($response->getContent())->not->toContain($this->citizen->id);
})->group('FR-009', 'NFR-013');

it('FR-020 filters by type, category, status, severity, source, area and an inclusive UTC date range', function (string $query, int $count) {
    a08Report($this->citizen, $this->fire, ['created_at' => '2026-12-01T10:00:00Z', 'administrative_area' => 'SYR.01/SYR.01.001', 'severity' => 'high']);
    a08Report($this->citizen, $this->theft, ['created_at' => '2026-12-02T10:00:00Z', 'current_status' => 'closed', 'closed_at' => now(), 'source' => 'sos']);

    a08RawGet('/api/v1/operations/reports', $query, $this->dispatcher)->assertOk()->assertJsonPath('meta.total', $count);
})->with([
    'type' => [fn () => 'report_type_id='.test()->fire, 1],
    'category' => ['category='.rawurlencode('البلاغات الأمنية'), 1],
    'open' => ['status=open', 1],
    'severity' => ['severity=high', 1],
    'source' => ['source=sos', 1],
    'area' => ['administrative_area='.rawurlencode('SYR.01/SYR.01.001'), 1],
    'inclusive range with offset' => ['created_from=2026-12-01T13:00:00%2B03:00&created_to=2026-12-01T10:00:00Z', 1],
    'everything' => ['', 2],
])->group('FR-020');

it('FR-020 rejects invalid dates, reversed ranges and malformed queries', function (string $query, int $status, ?string $field) {
    $response = a08RawGet('/api/v1/operations/reports', $query, $this->dispatcher)->assertStatus($status);
    $field === null ? $response->assertJsonPath('code', 'malformed_request') : $response->assertJsonValidationErrors([$field]);
})->with([
    'no offset' => ['created_from=2026-12-01T10:00:00', 422, 'created_from'],
    'not a day' => ['created_from=2026-02-30T10:00:00Z', 422, 'created_from'],
    'leap second' => ['created_to=2026-12-31T23:59:60Z', 422, 'created_to'],
    'reversed' => ['created_from=2026-12-02T00:00:00Z&created_to=2026-12-01T00:00:00Z', 422, 'created_to'],
    'unknown status' => ['status=queued', 422, 'status'],
    'bbox on the list' => ['bbox=1,1,2,2', 422, 'bbox'],
    'repeated sort' => ['sort=priority&sort=created_at', 400, null],
])->group('FR-020', 'NFR-013');

it('FR-019 returns reporter-free map points inside the bounding box and skips reports without a location', function () {
    $inside = a08Report($this->citizen, $this->fire, ['point' => [33.5138, 36.2765], 'is_anonymous' => true]);
    a08Report($this->citizen, $this->fire, ['point' => [36.2021, 37.1343]]);
    a08Report($this->citizen, $this->fire);

    $response = $this->getJson('/api/v1/operations/reports/map?bbox=36,33,37,34', bearer($this->dispatcher))
        ->assertOk()->assertMatchesContract()->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $inside)->assertJsonPath('data.0.location', ['latitude' => 33.5138, 'longitude' => 36.2765]);
    expect(array_keys($response->json('data.0')))->toBe(['id', 'report_type', 'severity', 'status', 'location']);
    $this->getJson('/api/v1/operations/reports/map', bearer($this->dispatcher))->assertOk()->assertJsonCount(2, 'data');
    $this->getJson('/api/v1/operations/reports/map?bbox=37,33,36,34', bearer($this->dispatcher))->assertUnprocessable()->assertJsonValidationErrors(['bbox']);
})->group('FR-019', 'FR-009', 'NFR-013');

it('FR-023 shows report detail with staff timeline and attachment links without writing anything', function () {
    $id = a08Report($this->citizen, $this->fire, ['is_anonymous' => true, 'point' => [33.5, 36.3]]);
    DB::table('report_timeline')->insert(['report_id' => $id, 'status' => 'under_review', 'changed_at' => now()->addMinute(), 'changed_by' => $this->dispatcher->id, 'note' => 'Checking', 'id' => 999]);
    DB::table('report_attachments')->insert(['id' => (string) Str::uuid(), 'report_id' => $id, 'file_url' => "reports/{$id}/x.jpg", 'file_type' => 'image', 'mime_type' => 'image/jpeg', 'size_bytes' => 10, 'uploaded_at' => now()]);
    $before = [DB::table('reports')->where('id', $id)->value('current_status'), DB::table('report_timeline')->count(), DB::table('audit_logs')->count()];

    $response = $this->getJson("/api/v1/operations/reports/{$id}", bearer($this->dispatcher))->assertOk()->assertMatchesContract()
        ->assertJsonPath('reporter', ['is_anonymous' => true, 'display_name' => 'Anonymous Reporter'])
        ->assertJsonPath('timeline.0.changed_by_role', 'system')->assertJsonPath('timeline.0.changed_by', null)
        ->assertJsonPath('timeline.1.changed_by_role', 'Dispatcher')->assertJsonPath('timeline.1.changed_by.id', $this->dispatcher->id)
        ->assertJsonPath('ai_extraction', null)->assertJsonPath('active_assignment', null)
        ->assertJsonCount(1, 'attachments');
    expect($response->json('attachments.0.download_url'))->toContain("/api/v1/operations/reports/{$id}/attachments/")
        ->and([DB::table('reports')->where('id', $id)->value('current_status'), DB::table('report_timeline')->count(), DB::table('audit_logs')->count()])->toBe($before);
})->group('FR-023', 'FR-009', 'NFR-010', 'NFR-013');

it('FR-023 NFR-007 requires a Dispatcher with report.view and returns 404 for unknown reports', function () {
    $id = a08Report($this->citizen, $this->fire);
    foreach (['/api/v1/operations/reports', '/api/v1/operations/reports/map', "/api/v1/operations/reports/{$id}"] as $url) {
        $this->getJson($url)->assertUnauthorized();
        $this->getJson($url, bearer($this->citizen))->assertForbidden();
    }
    DB::table('role_permissions')->where('role_id', roleIdOf(Role::DISPATCHER))
        ->whereIn('permission_id', DB::table('permissions')->where('code', 'report.view')->select('id'))->delete();
    $this->getJson('/api/v1/operations/reports', bearer(userWithRole(Role::DISPATCHER)))->assertForbidden();
    $this->getJson('/api/v1/operations/reports/'.Str::uuid(), bearer($this->dispatcher))->assertForbidden();
})->group('FR-023', 'NFR-007');

it('FR-023 returns 404 for a missing or malformed report id', function () {
    $this->getJson('/api/v1/operations/reports/'.Str::uuid(), bearer($this->dispatcher))->assertNotFound();
    $this->getJson('/api/v1/operations/reports/not-a-uuid', bearer($this->dispatcher))->assertNotFound();
})->group('FR-023');
