<?php

use App\Modules\Assignments\Events\FieldActionCreated;
use App\Modules\Identity\Models\Role;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

/** A small real JPEG with an EXIF APP1 segment that carries GPS-like data (as the S3 media tests). */
function s7JpegWithExif(): string
{
    $image = imagecreatetruecolor(9, 7);
    ob_start();
    imagejpeg($image);
    $jpeg = (string) ob_get_clean();
    $exif = "Exif\0\0".'II'.pack('vVv', 42, 8, 1).pack('vvVV', 34853, 4, 1, 26).pack('V', 0).'GPS-SECRET';

    return "\xff\xd8\xff\xe1".pack('n', strlen($exif) + 2).$exif.substr($jpeg, 2);
}

beforeEach(function () {
    seedIdentity();
    Storage::fake('local');
    $this->dispatcher = userWithRole(Role::DISPATCHER);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->type = insertReportType();
    $this->unit = newFieldUnit();
    $this->rep = representativeOf($this->unit, ['full_name' => 'Reem Hasan']);
});

/** @return array{0: string, 1: string} report id, assignment id */
function s7Mission(object $test, string $status = 'on_site', string $reportStatus = ''): array
{
    $id = insertReport($test->citizen, $test->type, ['current_status' => $reportStatus === '' ? $status : $reportStatus]);

    return [$id, insertAssignment($id, $test->unit, $test->dispatcher, $status)];
}

function s7Submit(object $test, string $assignmentId, array $form, ?object $as = null)
{
    return $test->post("/api/v1/field/assignments/{$assignmentId}/actions", $form, bearer($as ?? $test->rep) + ['Accept' => 'application/json']);
}

it('FR-033 broadcasts only the report ID to operations after saving an action', function (string $status) {
    Event::fake([FieldActionCreated::class]);
    [$reportId, $a] = s7Mission($this, $status);
    s7Submit($this, $a, ['action_taken' => 'Private field notes'])->assertCreated()->assertMatchesContract();

    Event::assertDispatchedTimes(FieldActionCreated::class, 1);
    Event::assertDispatched(FieldActionCreated::class, function ($event) use ($reportId) {
        expect($event)->toBeInstanceOf(ShouldDispatchAfterCommit::class)
            ->and($event->broadcastAs())->toBe('field_action.created')
            ->and($event->broadcastQueue())->toBe('broadcasts')
            ->and(array_column($event->broadcastOn(), 'name'))->toBe(['private-operations'])
            ->and($event->broadcastWith()['data'])->toBe(['report_id' => $reportId]);

        return true;
    });
})->with(['on_site', 'mission_completed'])->group('FR-033', 'NFR-013');

it('FR-033 D-04 stores a text field action while on site or after completion', function (string $status) {
    [, $a] = s7Mission($this, $status);

    $response = s7Submit($this, $a, ['action_taken' => '  Fire put out; two residents checked.  '])->assertCreated()->assertMatchesContract();

    expect($response->json())->toMatchArray([
        'assignment_id' => $a, 'action_taken' => 'Fire put out; two residents checked.', 'attachment_download_url' => null,
        'submitted_by' => ['id' => $this->rep->id, 'full_name' => 'Reem Hasan'],
    ]);
    expect(DB::table('field_actions')->count())->toBe(1)
        ->and(DB::table('notifications')->count())->toBe(0)
        ->and(DB::table('audit_logs')->count())->toBe(0);
})->with(['on_site', 'mission_completed'])->group('FR-033', 'D-04');

it('FR-033 preserves a saved action and its attachment when event delivery fails', function () {
    [, $a] = s7Mission($this);
    Event::listen(FieldActionCreated::class, static function () {
        throw new RuntimeException('Field update unavailable');
    });

    s7Submit($this, $a, [
        'action_taken' => 'Site secured',
        'attachment' => UploadedFile::fake()->createWithContent('site.jpg', s7JpegWithExif()),
    ])->assertCreated()->assertMatchesContract();

    expect(DB::table('field_actions')->count())->toBe(1);
    Storage::disk('local')->assertExists((string) DB::table('field_actions')->value('attachment_url'));
})->group('FR-033');

it('FR-033 D-23 D-24 stores one image with EXIF stripped and serves it to the unit and the dispatcher', function () {
    [$reportId, $a] = s7Mission($this);

    $response = s7Submit($this, $a, ['action_taken' => 'Photo of the site', 'attachment' => UploadedFile::fake()->createWithContent('site.jpg', s7JpegWithExif())])
        ->assertCreated()->assertMatchesContract();

    $path = (string) DB::table('field_actions')->value('attachment_url');
    expect($path)->toStartWith("field-actions/{$a}/")->toEndWith('.jpg')
        ->and(Storage::disk('local')->get($path))->not->toContain('GPS-SECRET')
        ->and($response->getContent())->not->toContain($path);
    $link = (string) $response->json('attachment_download_url');
    expect($link)->toContain("/api/v1/field/assignments/{$a}/actions/");
    $this->get($link, bearer($this->rep))->assertOk()->assertHeader('Content-Type', 'image/jpeg');

    $ops = $this->getJson("/api/v1/operations/reports/{$reportId}/field-actions", bearer($this->dispatcher))->assertOk()->assertMatchesContract();
    $opsLink = (string) $ops->json('data.0.attachment_download_url');
    expect($opsLink)->toContain("/api/v1/operations/reports/{$reportId}/field-actions/");
    $this->get($opsLink, bearer($this->dispatcher))->assertOk()->assertHeader('Cache-Control', 'no-store, private');
    $this->get($opsLink, bearer(representativeOf(newFieldUnit('Other'))))->assertForbidden();
})->group('FR-033', 'D-23', 'D-24', 'S7-D1');

it('FR-033 S7-G7 the text is required, at most 4000 characters, and the attachment must be supported media', function (array $form, string $field) {
    [, $a] = s7Mission($this);

    s7Submit($this, $a, $form)->assertStatus(422)->assertMatchesContract()->assertJsonValidationErrors($field);

    expect(DB::table('field_actions')->count())->toBe(0)->and(Storage::disk('local')->allFiles())->toBe([]);
})->with([
    'missing' => [[], 'action_taken'],
    'blank' => [['action_taken' => '   '], 'action_taken'],
    'too long' => [['action_taken' => str_repeat('س', 4001)], 'action_taken'],
    'not media' => [['action_taken' => 'ok', 'attachment' => UploadedFile::fake()->createWithContent('a.txt', 'hello')], 'attachment'],
    'unknown field' => [['action_taken' => 'ok', 'status' => 'done'], 'status'],
])->group('FR-033', 'D-24');

it('FR-033 state rules: too early 409 invalid_state_transition, cancelled 409 assignment_not_active, closed report 409 report_closed', function (string $mission, string $report, string $code) {
    Event::fake([FieldActionCreated::class]);
    [, $a] = s7Mission($this, $mission, $report);

    s7Submit($this, $a, ['action_taken' => 'Done'])->assertStatus(409)->assertMatchesContract()->assertJsonPath('code', $code);
    Event::assertNotDispatched(FieldActionCreated::class);
})->with([
    ['assigned', 'assigned', 'invalid_state_transition'],
    ['en_route', 'en_route', 'invalid_state_transition'],
    ['cancelled', 'assigned', 'assignment_not_active'],
    ['mission_completed', 'closed', 'report_closed'],
])->group('FR-033', 'D-04', 'D-28');

it('FR-033 lists actions newest first for the unit and across assignments for the dispatcher', function () {
    [$reportId, $a] = s7Mission($this);
    s7Submit($this, $a, ['action_taken' => 'First'])->assertCreated();
    $this->travel(1)->minutes();
    s7Submit($this, $a, ['action_taken' => 'Second'])->assertCreated();

    expect(array_column($this->getJson("/api/v1/field/assignments/{$a}/actions", bearer($this->rep))->assertOk()->assertMatchesContract()->json('data'), 'action_taken'))->toBe(['Second', 'First'])
        ->and(array_column($this->getJson("/api/v1/operations/reports/{$reportId}/field-actions", bearer($this->dispatcher))->json('data'), 'action_taken'))->toBe(['Second', 'First']);
    $this->getJson('/api/v1/operations/reports/'.Str::uuid().'/field-actions', bearer($this->dispatcher))->assertNotFound()->assertMatchesContract();
})->group('FR-033');

it('FR-033 NFR-007 another unit cannot submit, list or download', function () {
    [, $a] = s7Mission($this);
    $intruder = representativeOf(newFieldUnit('Other'));

    s7Submit($this, $a, ['action_taken' => 'x'], $intruder)->assertNotFound()->assertMatchesContract();
    $this->getJson("/api/v1/field/assignments/{$a}/actions", bearer($intruder))->assertNotFound();
    $this->getJson("/api/v1/field/assignments/{$a}/actions", bearer($this->dispatcher))->assertForbidden();
})->group('FR-033', 'NFR-007');

it('NFR-011 S7-G7 field actions are limited to 30 per hour per representative', function () {
    config(['rate-limits.field_action.per_hour' => 2]);
    [, $a] = s7Mission($this);

    s7Submit($this, $a, ['action_taken' => '1'])->assertCreated();
    s7Submit($this, $a, ['action_taken' => '2'])->assertCreated();
    s7Submit($this, $a, ['action_taken' => '3'])->assertStatus(429)->assertMatchesContract()->assertJsonPath('code', 'rate_limited')->assertHeader('Retry-After');
})->group('NFR-011', 'FR-033');
