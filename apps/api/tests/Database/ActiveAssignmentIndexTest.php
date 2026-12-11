<?php

use App\Modules\Identity\Models\Role;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

/*
| S7 exit criterion: the partial unique index `assignments_one_active_per_report` (STATE_TRANSITIONS §2.1) is
| the database guard behind "one active (non-cancelled) assignment per report".
*/

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    $this->dispatcher = userWithRole(Role::DISPATCHER);
    $this->report = insertReport(userWithRole(Role::CITIZEN), insertReportType(), ['current_status' => 'assigned']);
    $this->unit = newFieldUnit();
});

it('FR-026 the index exists as a partial unique index on report_id where mission_status <> cancelled', function () {
    $definition = (string) DB::table('pg_indexes')->where('indexname', 'assignments_one_active_per_report')->value('indexdef');

    expect($definition)->toContain('CREATE UNIQUE INDEX')->toContain('(report_id)')->toContain("mission_status <> 'cancelled'");
})->group('FR-026');

it('FR-026 refuses a second non-cancelled assignment for the same report, whatever its status', function (string $first, string $second) {
    insertAssignment($this->report, $this->unit, $this->dispatcher, $first);

    expect(fn () => insertAssignment($this->report, newFieldUnit('Second'), $this->dispatcher, $second))
        ->toThrow(QueryException::class, 'assignments_one_active_per_report');
})->with([
    ['assigned', 'assigned'], ['en_route', 'assigned'], ['on_site', 'en_route'], ['mission_completed', 'assigned'],
])->group('FR-026');

it('FR-026 accepts a new active assignment once the previous one is cancelled, and any number of cancelled ones', function () {
    insertAssignment($this->report, $this->unit, $this->dispatcher, 'cancelled');
    insertAssignment($this->report, $this->unit, $this->dispatcher, 'cancelled');
    insertAssignment($this->report, $this->unit, $this->dispatcher, 'assigned');

    expect(DB::table('assignments')->where('report_id', $this->report)->count())->toBe(3);
})->group('FR-026');

it('FR-026 different reports each keep their own active assignment', function () {
    $other = insertReport(userWithRole(Role::CITIZEN), insertReportType('تسرب غاز'), ['current_status' => 'assigned']);
    insertAssignment($this->report, $this->unit, $this->dispatcher);
    insertAssignment($other, $this->unit, $this->dispatcher);

    expect(DB::table('assignments')->where('mission_status', 'assigned')->count())->toBe(2);
})->group('FR-026');
