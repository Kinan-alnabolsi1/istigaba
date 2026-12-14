<?php

use App\Modules\Identity\Models\Role;
use App\Modules\Reporting\Actions\CreateAiBotReportAction;
use App\Modules\Reporting\DTOs\AiBotReportData;
use App\Modules\Reporting\Events\ReportCreated;
use App\Modules\Reporting\Exceptions\SosTypeNotAllowed;
use App\Support\Priority\PriorityMatrix;
use Database\Seeders\ReportTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;

/*
| S8 A6: Reporting's CreateAiBotReportAction (FR-017; plan §3.2 confirm, A-5 priority, R-EVT). Called by the
| AiDrafts confirm action inside its own transaction.
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    Artisan::call('db:seed', ['--class' => ReportTypeSeeder::class, '--force' => true]);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->fire = DB::table('report_types')->where('name', 'حريق')->first();
});

function s8BotReport(object $test, array $overrides = []): AiBotReportData
{
    return new AiBotReportData(...array_replace([
        'citizenId' => $test->citizen->id,
        'reportTypeId' => (int) $test->fire->id,
        'isAnonymous' => true,
        'description' => 'الوصف المؤكد',
        'severity' => 'high',
        'location' => ['latitude' => 33.5031, 'longitude' => 36.2489],
        'locationText' => 'المزة',
    ], $overrides));
}

it('FR-017 creates an ai_bot report in status received with the confirmed fields and one timeline row', function () {
    Event::fake([ReportCreated::class]);

    $report = app(CreateAiBotReportAction::class)->handle(s8BotReport($this));

    $row = DB::table('reports')->where('id', $report->id)->first();
    expect($row->source)->toBe('ai_bot')
        ->and($row->current_status)->toBe('received')
        ->and($row->reporter_id)->toBe($this->citizen->id)
        ->and($row->is_anonymous)->toBeTrue()
        ->and($row->description)->toBe('الوصف المؤكد')
        ->and($row->severity)->toBe('high')
        ->and($row->location_text)->toBe('المزة')
        ->and((float) DB::scalar('SELECT ST_Y(location::geometry) FROM reports WHERE id = ?', [$report->id]))->toEqualWithDelta(33.5031, 1e-6)
        ->and(DB::table('report_timeline')->where('report_id', $report->id)->pluck('status')->all())->toBe(['received'])
        ->and($report->source)->toBe('ai_bot')
        ->and($report->severity)->toBe('high')
        ->and($report->attachments)->toBe([]);
    Event::assertDispatched(ReportCreated::class, fn (ReportCreated $e) => $e->reportId === $report->id);
})->group('FR-017');

it('FR-017 A-5 the priority comes from the PriorityMatrix, and a null severity leaves it null', function (?string $severity) {
    $report = app(CreateAiBotReportAction::class)->handle(s8BotReport($this, ['severity' => $severity]));

    $expected = PriorityMatrix::score((int) $this->fire->id, 'حريق', $severity);
    expect(DB::table('reports')->where('id', $report->id)->value('priority_score'))->toBe($expected);
    if ($severity === null) {
        expect($expected)->toBeNull();
    }
})->with(['critical', 'low', null])->group('FR-017', 'FR-022');

it('FR-017 LOC-1 without a device location the report has no map point', function () {
    $report = app(CreateAiBotReportAction::class)->handle(s8BotReport($this, ['location' => null]));

    expect(DB::table('reports')->where('id', $report->id)->value('location'))->toBeNull()
        ->and(DB::table('reports')->where('id', $report->id)->value('location_text'))->toBe('المزة');
})->group('FR-017');

it('FR-017 D-25 the SOS type is refused and nothing is written', function () {
    $sos = (int) DB::table('report_types')->where('name', 'SOS عام')->value('id');

    expect(fn () => app(CreateAiBotReportAction::class)->handle(s8BotReport($this, ['reportTypeId' => $sos])))
        ->toThrow(SosTypeNotAllowed::class);
    expect(DB::table('reports')->count())->toBe(0);
})->group('FR-017');

it('FR-017 report.created is dispatched only after the surrounding transaction commits', function () {
    Event::fake([ReportCreated::class]);

    DB::transaction(function () {
        app(CreateAiBotReportAction::class)->handle(s8BotReport($this));
        Event::assertNotDispatched(ReportCreated::class);
    });

    Event::assertDispatched(ReportCreated::class);
})->group('FR-017', 'NFR-002');
