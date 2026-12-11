<?php

use App\Modules\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Symfony\Component\Yaml\Yaml;
use Tests\Contract\Concerns\ContractValidator;

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    $this->dispatcher = userWithRole(Role::DISPATCHER);
    $this->citizen = userWithRole(Role::CITIZEN, ['full_name' => 'Sara Ahmad', 'phone' => '+963900000111']);
    $this->type = insertReportType();
    $this->unit = newFieldUnit();
    $this->other = newFieldUnit('Other unit');
    $this->rep = representativeOf($this->unit);
});

function s7List(object $test, string $query = '')
{
    return $test->getJson('/api/v1/field/assignments'.$query, bearer($test->rep));
}

it('FR-031 lists only the assignments of the caller\'s unit', function () {
    $mine = insertAssignment(insertReport($this->citizen, $this->type, ['current_status' => 'assigned']), $this->unit, $this->dispatcher);
    insertAssignment(insertReport($this->citizen, $this->type, ['current_status' => 'assigned']), $this->other, $this->dispatcher);

    $response = s7List($this)->assertOk()->assertMatchesContract();

    expect(array_column($response->json('data'), 'id'))->toBe([$mine])
        ->and($response->json('meta'))->toBe(['page' => 1, 'per_page' => 25, 'total' => 1])
        ->and($response->json('data.0'))->not->toHaveKey('reporter');
})->group('FR-031');

it('FR-031 S7-G3 active=true is ordered by severity then oldest first; active=false is the history', function () {
    $low = insertAssignment(insertReport($this->citizen, $this->type, ['current_status' => 'assigned', 'severity' => 'low']), $this->unit, $this->dispatcher, 'assigned', ['assigned_at' => now()->subHours(3)]);
    $critical = insertAssignment(insertReport($this->citizen, $this->type, ['current_status' => 'en_route', 'severity' => 'critical']), $this->unit, $this->dispatcher, 'en_route', ['assigned_at' => now()->subHour()]);
    $none = insertAssignment(insertReport($this->citizen, $this->type, ['current_status' => 'on_site']), $this->unit, $this->dispatcher, 'on_site', ['assigned_at' => now()->subHours(5)]);
    $criticalOlder = insertAssignment(insertReport($this->citizen, $this->type, ['current_status' => 'assigned', 'severity' => 'critical']), $this->unit, $this->dispatcher, 'assigned', ['assigned_at' => now()->subHours(2)]);
    $done = insertAssignment(insertReport($this->citizen, $this->type, ['current_status' => 'mission_completed']), $this->unit, $this->dispatcher, 'mission_completed', ['assigned_at' => now()->subDays(2)]);
    $cancelled = insertAssignment(insertReport($this->citizen, $this->type, ['current_status' => 'assigned']), $this->unit, $this->dispatcher, 'cancelled', ['assigned_at' => now()->subDay()]);

    expect(array_column(s7List($this, '?active=true')->assertOk()->assertMatchesContract()->json('data'), 'id'))->toBe([$criticalOlder, $critical, $low, $none]);
    $history = s7List($this, '?active=false')->assertOk()->assertMatchesContract();
    expect(array_column($history->json('data'), 'id'))->toBe([$cancelled, $done])
        ->and($history->json('data.0.cancelled_at'))->not->toBeNull()
        ->and($history->json('data.1.completed_at'))->not->toBeNull();
    expect(s7List($this)->json('meta.total'))->toBe(6);
})->group('FR-031');

it('FR-031 N-G4 filters by mission_status and report_id; bad values are 400', function () {
    $report = insertReport($this->citizen, $this->type, ['current_status' => 'en_route']);
    $old = insertAssignment($report, $this->unit, $this->dispatcher, 'cancelled', ['assigned_at' => now()->subHour()]);
    $a = insertAssignment($report, $this->unit, $this->dispatcher, 'en_route');
    insertAssignment(insertReport($this->citizen, $this->type, ['current_status' => 'assigned']), $this->unit, $this->dispatcher);

    expect(array_column(s7List($this, '?report_id='.$report)->assertOk()->json('data'), 'id'))->toBe([$a, $old])
        ->and(array_column(s7List($this, '?mission_status=en_route')->json('data'), 'id'))->toBe([$a]);
    s7List($this, '?mission_status=done')->assertStatus(400)->assertMatchesContract();
    s7List($this, '?report_id=x')->assertStatus(400);
    s7List($this, '?active=maybe')->assertStatus(400);
    s7List($this, '?per_page=101')->assertStatus(400);
})->group('FR-031');

it('FR-031 D-19 the detail shows an identified reporter by display name only', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'assigned', 'severity' => 'high', 'description' => 'Smoke', 'point' => [33.5, 36.25], 'location_text' => 'Mazzeh']);
    $a = insertAssignment($id, $this->unit, $this->dispatcher);

    $response = $this->getJson("/api/v1/field/assignments/{$a}", bearer($this->rep))->assertOk()->assertMatchesContract();

    expect($response->json('reporter'))->toBe(['is_anonymous' => false, 'display_name' => 'Sara Ahmad'])
        ->and($response->json('description'))->toBe('Smoke')
        ->and($response->json('report'))->toMatchArray(['severity' => 'high', 'status' => 'assigned', 'location_text' => 'Mazzeh', 'location' => ['latitude' => 33.5, 'longitude' => 36.25]])
        ->and($response->getContent())->not->toContain('+963900000111')->not->toContain($this->citizen->id)->not->toContain($this->citizen->email);
})->group('FR-031', 'D-19', 'NFR-013');

it('FR-031 H1 an anonymous reporter is the fixed label', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'assigned', 'is_anonymous' => true]);
    $a = insertAssignment($id, $this->unit, $this->dispatcher);

    $response = $this->getJson("/api/v1/field/assignments/{$a}", bearer($this->rep))->assertOk()->assertMatchesContract();

    expect($response->json('reporter'))->toBe(['is_anonymous' => true, 'display_name' => 'Anonymous Reporter'])
        ->and($response->getContent())->not->toContain('Sara Ahmad');
})->group('FR-031', 'H1', 'NFR-013');

it('FR-031 another unit\'s assignment is 404, a cancelled one of my unit stays readable', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'assigned']);
    $theirs = insertAssignment($id, $this->other, $this->dispatcher);
    $mineCancelled = insertAssignment(insertReport($this->citizen, $this->type, ['current_status' => 'closed']), $this->unit, $this->dispatcher, 'cancelled');

    $this->getJson("/api/v1/field/assignments/{$theirs}", bearer($this->rep))->assertNotFound()->assertMatchesContract();
    $this->getJson('/api/v1/field/assignments/'.Str::uuid(), bearer($this->rep))->assertNotFound();
    $this->getJson("/api/v1/field/assignments/{$mineCancelled}", bearer($this->rep))->assertOk()->assertJsonPath('mission_status', 'cancelled');
})->group('FR-031', 'NFR-007');

it('FR-031 S7-D1 report attachments download through a signed field link of the own unit only', function () {
    Storage::fake('local');
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'assigned']);
    $file = (string) Str::uuid();
    Storage::disk('local')->put("reports/{$id}/{$file}.jpg", 'JPEGBYTES');
    DB::table('report_attachments')->insert(['id' => $file, 'report_id' => $id, 'file_url' => "reports/{$id}/{$file}.jpg", 'file_type' => 'image', 'mime_type' => 'image/jpeg', 'size_bytes' => 9, 'uploaded_at' => now()]);
    $a = insertAssignment($id, $this->unit, $this->dispatcher);

    $link = $this->getJson("/api/v1/field/assignments/{$a}", bearer($this->rep))->assertOk()->json('attachments.0.download_url');

    expect($link)->toContain("/api/v1/field/assignments/{$a}/attachments/{$file}");
    $download = $this->get($link, bearer($this->rep))->assertOk()->assertHeader('Content-Type', 'image/jpeg');
    expect($download->streamedContent())->toBe('JPEGBYTES');
    $this->get($link, bearer(representativeOf($this->other)))->assertNotFound();
    $this->get($link, ['Accept' => 'application/json'])->assertUnauthorized();
    $this->get(str_replace('signature=', 'signature=0', $link), bearer($this->rep))->assertForbidden();
})->group('FR-031', 'S7-D1', 'NFR-013');

it('S7-G2 every getFieldAssignment example matches FieldAssignment', function () {
    $doc = Yaml::parseFile(base_path('../../docs/api/openapi.yaml'));
    $examples = $doc['paths']['/field/assignments/{assignmentId}']['get']['responses']['200']['content']['application/json']['examples'];

    expect($examples)->toHaveCount(4);
    foreach ($examples as $example) {
        $response = TestResponse::fromBaseResponse(new JsonResponse($example['value']), Request::create('/api/v1/field/assignments/x', 'GET'));
        ContractValidator::assert($response, '/field/assignments/{assignmentId}');
    }
})->group('FR-031');
