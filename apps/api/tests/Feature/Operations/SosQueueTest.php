<?php

use App\Modules\Identity\Models\Role;
use Database\Seeders\ReportTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

beforeEach(function () {
    Cache::flush();
    seedIdentity();
    $this->seed(ReportTypeSeeder::class);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->dispatcher = userWithRole(Role::DISPATCHER);

    // An older, unclassified manual report (no severity, no score), as every S3 manual report is.
    $this->manualId = (string) DB::table('reports')->insertGetId([
        'reporter_id' => $this->citizen->id,
        'report_type_id' => DB::table('report_types')->where('name', 'حريق')->value('id'),
        'source' => 'manual', 'is_anonymous' => false, 'description' => 'Smoke.',
        'location' => DB::raw("ST_GeogFromText('SRID=4326;POINT(36.28 33.51)')"),
        'current_status' => 'received', 'created_at' => now()->subHour(),
    ]);
});

function sendSos(object $test, ?array $location): string
{
    return $test->withHeaders(bearer($test->citizen) + ['Idempotency-Key' => (string) Str::uuid()])
        ->postJson('/api/v1/me/reports/sos', ['location' => $location])
        ->assertCreated()->json('id');
}

it('FR-006 FR-022 an open SOS sorts before older unclassified reports, with its score and critical severity', function () {
    $sosId = sendSos($this, ['latitude' => 33.52, 'longitude' => 36.29]);

    $this->getJson('/api/v1/operations/reports?sort=priority', bearer($this->dispatcher))
        ->assertOk()->assertMatchesContract()
        ->assertJsonPath('data.0.id', $sosId)
        ->assertJsonPath('data.0.source', 'sos')
        ->assertJsonPath('data.0.severity', 'critical')
        ->assertJsonPath('data.0.priority_score', 495)
        ->assertJsonPath('data.0.reporter.is_anonymous', false)
        ->assertJsonPath('data.1.id', $this->manualId);
})->group('FR-006', 'FR-022');

it('FR-006 D-09 an SOS without location is in the queue but not among the map points', function () {
    $sosId = sendSos($this, null);

    $this->getJson('/api/v1/operations/reports', bearer($this->dispatcher))
        ->assertOk()->assertJsonPath('data.0.id', $sosId)->assertJsonPath('data.0.location', null);
    $this->getJson('/api/v1/operations/reports/map', bearer($this->dispatcher))
        ->assertOk()->assertMatchesContract()->assertJsonMissing(['id' => $sosId]);
    $this->getJson("/api/v1/operations/reports/{$sosId}", bearer($this->dispatcher))
        ->assertOk()->assertMatchesContract()->assertJsonPath('location', null)->assertJsonPath('severity', 'critical');
})->group('FR-006');
