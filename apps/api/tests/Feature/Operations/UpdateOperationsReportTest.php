<?php

use App\Modules\Audit\Models\AuditLog;
use App\Modules\Identity\Models\Role;
use App\Modules\Notifications\Events\NotificationCreated;
use App\Modules\Operations\Events\ReporterReportStatusChanged;
use App\Modules\Operations\Events\ReportStatusChanged;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    $this->dispatcher = userWithRole(Role::DISPATCHER);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->fire = insertReportType('حريق');
    $this->theft = insertReportType('سرقة', 'البلاغات الأمنية', 'الشرطة');
    $this->sos = insertReportType('SOS عام', 'طوارئ عامة', 'غرفة العمليات / الطوارئ العامة');
    // Deployment mapping keyed by this database's ids (S6-D3): fire 85, theft 20.
    config(['priority.type_offsets' => [$this->fire => 85, $this->theft => 20]]);
});

function s6Patch(object $test, string $id, array $body)
{
    return $test->patchJson("/api/v1/operations/reports/{$id}", $body, bearer($test->dispatcher));
}

it('FR-024 edits the operational fields and returns the operations view', function () {
    $id = insertReport($this->citizen, $this->fire);

    $response = s6Patch($this, $id, [
        'report_type_id' => $this->theft, 'severity' => 'high', 'description' => '  Two people, grey backpack.  ',
        'location' => ['latitude' => 33.5136, 'longitude' => 36.317], 'location_text' => 'Bab Touma square',
        'administrative_area' => 'Bab Touma',
    ])->assertOk()->assertMatchesContract();

    expect($response->json())->toMatchArray([
        'severity' => 'high', 'priority_score' => 320, 'description' => 'Two people, grey backpack.',
        'location_text' => 'Bab Touma square', 'administrative_area' => 'Bab Touma', 'status' => 'received',
    ])->and($response->json('report_type.id'))->toBe($this->theft)
        ->and($response->json('location'))->toBe(['latitude' => 33.5136, 'longitude' => 36.317]);
})->group('FR-024');

it('FR-022 FR-024 severity and type changes recalculate the score; an unmapped type is unclassified', function () {
    $id = insertReport($this->citizen, $this->fire);

    s6Patch($this, $id, ['severity' => 'critical'])->assertOk()->assertJsonPath('priority_score', 485);
    s6Patch($this, $id, ['report_type_id' => $this->theft])->assertOk()->assertJsonPath('priority_score', 420);
    $unmapped = insertReportType('انزلاق تربة');
    s6Patch($this, $id, ['report_type_id' => $unmapped])->assertOk()->assertJsonPath('priority_score', null)->assertJsonPath('severity', 'critical');
})->group('FR-022', 'FR-024');

it('FR-022 an SOS report keeps the SOS row when its severity is changed', function () {
    $id = insertReport($this->citizen, $this->sos, ['source' => 'sos', 'severity' => 'critical', 'priority_score' => 495]);

    s6Patch($this, $id, ['severity' => 'medium'])->assertOk()->assertJsonPath('priority_score', 295);
})->group('FR-022', 'FR-006');

it('FR-024 the SOS type cannot be chosen and an unknown type is 422', function () {
    $id = insertReport($this->citizen, $this->fire);

    s6Patch($this, $id, ['report_type_id' => $this->sos])->assertStatus(422)->assertMatchesContract()->assertJsonPath('code', 'sos_type_not_allowed');
    s6Patch($this, $id, ['report_type_id' => 999999])->assertStatus(422)->assertJsonValidationErrors('report_type_id');
})->group('FR-024', 'FR-008');

it('FR-024 identity and lifecycle fields are not editable (422)', function (string $field, mixed $value) {
    $id = insertReport($this->citizen, $this->fire);

    s6Patch($this, $id, [$field => $value])->assertStatus(422)->assertMatchesContract()->assertJsonValidationErrors($field);

    expect(AuditLog::query()->count())->toBe(0);
})->with([
    ['reporter_id', 'x'], ['is_anonymous', true], ['current_status', 'closed'], ['source', 'sos'], ['priority_score', 999],
])->group('FR-024', 'FR-009', 'NFR-013');

it('FR-024 validates the body: empty, too long, bad severity, bad location', function (array $body, string $field) {
    $id = insertReport($this->citizen, $this->fire);

    s6Patch($this, $id, $body)->assertStatus(422)->assertJsonValidationErrors($field);
})->with([
    'empty body' => [[], 'body'],
    'description over 4000' => [['description' => str_repeat('أ', 4001)], 'description'],
    'severity' => [['severity' => 'extreme'], 'severity'],
    'latitude' => [['location' => ['latitude' => 91, 'longitude' => 1]], 'location.latitude'],
    'extra location key' => [['location' => ['latitude' => 1, 'longitude' => 1, 'x' => 1]], 'location'],
    'location text over 255' => [['location_text' => str_repeat('a', 256)], 'location_text'],
    'area over 100' => [['administrative_area' => str_repeat('a', 101)], 'administrative_area'],
    'null severity' => [['severity' => null], 'severity'],
])->group('FR-024');

it('FR-024 a description of exactly 4000 characters is accepted; an empty text clears the field', function () {
    $id = insertReport($this->citizen, $this->fire, ['location_text' => 'Old place', 'administrative_area' => 'Old area']);

    s6Patch($this, $id, ['description' => str_repeat('أ', 4000)])->assertOk();
    s6Patch($this, $id, ['location_text' => '', 'administrative_area' => '   ', 'description' => ''])->assertOk()
        ->assertJsonPath('location_text', null)->assertJsonPath('administrative_area', null)->assertJsonPath('description', null);
})->group('FR-024');

it('NFR-010 FR-024 one report.edit audit row holds the old and new values of the changed fields only', function () {
    $id = insertReport($this->citizen, $this->fire, ['severity' => 'medium', 'priority_score' => 285, 'location_text' => 'Same']);

    s6Patch($this, $id, ['severity' => 'high', 'location_text' => 'Same'])->assertOk();

    $row = AuditLog::query()->sole();
    expect($row->action)->toBe('report.edit')->and($row->actor_id)->toBe($this->dispatcher->id)
        ->and($row->entity_type)->toBe('report')->and($row->entity_id)->toBe($id)
        ->and($row->old_value)->toBe(['severity' => 'medium', 'priority_score' => '285.00'])
        ->and($row->new_value)->toBe(['severity' => 'high', 'priority_score' => '385.00']);
})->group('NFR-010', 'FR-024', 'H4');

it('FR-024 a request that changes nothing writes no audit row and emits no event', function () {
    Event::fake([ReportStatusChanged::class]);
    $id = insertReport($this->citizen, $this->fire, ['severity' => 'high', 'priority_score' => 385]);

    s6Patch($this, $id, ['severity' => 'high'])->assertOk()->assertMatchesContract();

    expect(AuditLog::query()->count())->toBe(0);
    Event::assertNotDispatched(ReportStatusChanged::class);
})->group('FR-024', 'NFR-010');

it('NFR-002 a map-visible change emits report.status_changed to operations only; nobody is notified', function () {
    Event::fake([ReportStatusChanged::class, ReporterReportStatusChanged::class, NotificationCreated::class]);
    $id = insertReport($this->citizen, $this->fire);

    s6Patch($this, $id, ['severity' => 'low'])->assertOk();

    Event::assertDispatched(ReportStatusChanged::class, fn (ReportStatusChanged $e) => $e->broadcastWith()['data']['severity'] === 'low'
        && $e->broadcastWith()['data']['status'] === 'received' && $e->broadcastWith()['data']['previous_status'] === 'received');
    Event::assertNotDispatched(ReporterReportStatusChanged::class);
    Event::assertNotDispatched(NotificationCreated::class);
    expect(DB::table('report_timeline')->where('report_id', $id)->count())->toBe(1);
})->group('NFR-002', 'FR-024', 'FR-019');

it('FR-024 D-28 a closed report cannot be edited (409 report_closed)', function () {
    $id = insertReport($this->citizen, $this->fire, ['current_status' => 'closed', 'closed_at' => now(), 'close_reason' => 'Duplicate']);

    s6Patch($this, $id, ['severity' => 'high'])->assertStatus(409)->assertMatchesContract()->assertJsonPath('code', 'report_closed');

    expect(DB::table('reports')->where('id', $id)->value('severity'))->toBeNull();
})->group('FR-024');

it('FR-024 an unknown report is 404 and a malformed body is 400', function () {
    s6Patch($this, (string) Str::uuid(), ['severity' => 'high'])->assertNotFound()->assertMatchesContract();
    $id = insertReport($this->citizen, $this->fire);
    $this->call('PATCH', "/api/v1/operations/reports/{$id}", [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', 'HTTP_AUTHORIZATION' => bearer($this->dispatcher)['Authorization']], '[1,2]')
        ->assertStatus(400);
})->group('FR-024');

it('NFR-007 only a dispatcher with report.edit may edit', function () {
    $id = insertReport($this->citizen, $this->fire);
    $this->patchJson("/api/v1/operations/reports/{$id}", ['severity' => 'low'], bearer($this->citizen))->assertForbidden();
    $this->patchJson("/api/v1/operations/reports/{$id}", ['severity' => 'low'], bearer(userWithRole(Role::FIELD_UNIT_REPRESENTATIVE)))->assertForbidden();
    $this->patchJson("/api/v1/operations/reports/{$id}", ['severity' => 'low'])->assertUnauthorized();
})->group('NFR-007', 'FR-024');
