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

/** Inserts a report row directly so list tests control status, source and time. */
function a06Report(User $owner, int $typeId, array $attributes = []): string
{
    $id = (string) Str::uuid();
    DB::table('reports')->insert($attributes + [
        'id' => $id, 'reporter_id' => $owner->id, 'report_type_id' => $typeId, 'source' => 'manual',
        'is_anonymous' => false, 'description' => 'Report '.$id, 'current_status' => 'received',
        'created_at' => now(), 'updated_at' => now(),
    ]);
    DB::table('report_timeline')->insert(['report_id' => $id, 'status' => 'received', 'changed_at' => $attributes['created_at'] ?? now()]);

    return $id;
}

/** GET with an exact raw QUERY_STRING. The test client otherwise rebuilds it and drops repeated keys. */
function a06RawGet(string $path, string $query, User $user): TestResponse
{
    $request = Request::create($path, 'GET', server: [
        'HTTP_AUTHORIZATION' => 'Bearer '.accessTokenFor($user),
        'HTTP_ACCEPT' => 'application/json',
    ]);
    $request->server->set('QUERY_STRING', $query);

    return TestResponse::fromBaseResponse(app(Kernel::class)->handle($request));
}

beforeEach(function () {
    seedIdentity();
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->typeId = (int) DB::table('report_types')->insertGetId([
        'category' => 'الطوارئ المدنية', 'name' => 'حريق', 'responsible_authority' => 'الدفاع المدني',
    ]);
});

it('FR-010 FR-009 lists only the caller\'s reports, anonymous ones included, newest first', function () {
    $old = a06Report($this->citizen, $this->typeId, ['created_at' => now()->subDays(2), 'is_anonymous' => true]);
    $new = a06Report($this->citizen, $this->typeId, ['created_at' => now()->subDay()]);
    a06Report(userWithRole(Role::CITIZEN), $this->typeId);

    $this->getJson('/api/v1/me/reports', bearer($this->citizen))->assertOk()->assertMatchesContract()
        ->assertJsonPath('meta', ['page' => 1, 'per_page' => 25, 'total' => 2])
        ->assertJsonPath('data.0.id', $new)->assertJsonPath('data.1.id', $old)
        ->assertJsonPath('data.1.is_anonymous', true)
        ->assertJsonMissingPath('data.0.reporter_id')->assertJsonMissingPath('data.0.priority_score');
    $this->getJson('/api/v1/me/reports?sort=created_at&per_page=1&page=2', bearer($this->citizen))->assertOk()
        ->assertJsonPath('meta.total', 2)->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $new);
})->group('FR-010', 'FR-009', 'NFR-007', 'NFR-013');

it('FR-010 filters by status with the open alias, comma lists and repeated keys', function (string $query, array $expected) {
    $ids = [];
    foreach (['received', 'under_review', 'closed'] as $i => $status) {
        $ids[$status] = a06Report($this->citizen, $this->typeId, ['current_status' => $status, 'created_at' => now()->subMinutes(10 - $i)]);
    }

    $got = array_column(a06RawGet('/api/v1/me/reports', $query, $this->citizen)->assertOk()->json('data'), 'status');
    sort($got);
    expect($got)->toBe($expected);
})->with([
    'open' => ['status=open', ['received', 'under_review']],
    'closed' => ['status=closed', ['closed']],
    'open,closed' => ['status=open%2Cclosed', ['closed', 'received', 'under_review']],
    'repeated' => ['status=received&status=closed', ['closed', 'received']],
    'mixed and duplicate' => ['status=open,received&status=closed', ['closed', 'received', 'under_review']],
    'omitted' => ['', ['closed', 'received', 'under_review']],
])->group('FR-010');

it('FR-010 returns 422 for empty, unknown or unsupported filters and 400 for malformed queries', function (string $query, int $status, ?string $field) {
    $response = a06RawGet('/api/v1/me/reports', $query, $this->citizen)->assertStatus($status);
    if ($field === null) {
        $response->assertJsonPath('code', 'malformed_request');
    } else {
        $response->assertJsonPath('code', 'validation_failed')->assertJsonValidationErrors([$field]);
    }
})->with([
    'empty status' => ['status=', 422, 'status'],
    'empty list item' => ['status=open,,closed', 422, 'status'],
    'unknown status' => ['status=queued', 422, 'status'],
    'unsupported filter' => ['unexpected_filter=value', 422, 'unexpected_filter'],
    'bad sort' => ['sort=name', 422, 'sort'],
    'per_page too big' => ['per_page=101', 422, 'per_page'],
    'bare key' => ['status', 400, null],
    'bad escape' => ['status=%ZZ', 400, null],
    'bracket key' => ['status[]=open', 400, null],
    'empty pair' => ['status=open&&source=manual', 400, null],
    'repeated singleton' => ['sort=created_at&sort=-created_at', 400, null],
])->group('FR-010', 'NFR-013');

it('FR-010 NFR-007 is for Citizens only', function () {
    $this->getJson('/api/v1/me/reports')->assertUnauthorized();
    $this->getJson('/api/v1/me/reports', bearer(userWithRole(Role::DISPATCHER)))->assertForbidden();
})->group('FR-010', 'NFR-007');

it('FR-010 shows the owner\'s report with its full status timeline and close details', function () {
    $id = a06Report($this->citizen, $this->typeId, [
        'current_status' => 'closed', 'close_reason' => 'Handled by civil defence.', 'closed_at' => now(),
        'created_at' => now()->subHour(), 'is_anonymous' => true,
    ]);
    DB::table('report_timeline')->insert([
        ['report_id' => $id, 'status' => 'under_review', 'changed_at' => now()->subMinutes(30), 'note' => 'internal', 'changed_by' => userWithRole(Role::DISPATCHER)->id],
        ['report_id' => $id, 'status' => 'closed', 'changed_at' => now(), 'note' => null, 'changed_by' => null],
    ]);

    $this->getJson("/api/v1/me/reports/{$id}", bearer($this->citizen))->assertOk()->assertMatchesContract()
        ->assertJsonPath('is_anonymous', true)->assertJsonPath('status', 'closed')
        ->assertJsonPath('close_reason', 'Handled by civil defence.')
        ->assertJsonCount(3, 'timeline')
        ->assertJsonPath('timeline.0.status', 'received')->assertJsonPath('timeline.1.status', 'under_review')
        ->assertJsonPath('timeline.2.status', 'closed')
        ->assertJsonMissingPath('timeline.1.note')->assertJsonMissingPath('timeline.1.changed_by')
        ->assertJsonMissingPath('priority_score')->assertJsonMissingPath('assignment');
})->group('FR-010', 'FR-009', 'NFR-013');

it('FR-010 hides missing, foreign and malformed report ids behind the same 404', function () {
    $foreign = a06Report(userWithRole(Role::CITIZEN), $this->typeId);
    foreach ([$foreign, (string) Str::uuid(), 'not-a-uuid'] as $id) {
        $this->getJson("/api/v1/me/reports/{$id}", bearer($this->citizen))->assertNotFound()->assertJsonPath('code', 'not_found');
    }
})->group('FR-010', 'FR-009', 'NFR-007');
