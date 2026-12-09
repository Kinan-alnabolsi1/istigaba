<?php

use App\Modules\Identity\Models\Role;
use App\Support\Exceptions\QueryFailureReport;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Log\Events\MessageLogged;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;

/*
| H6 central rule (docs/plans/S5.md, owner decision 2026-12-09): a failed query is logged without its SQL
| values or the driver message. Found with the SOS privacy case (P10); this case covers the anonymous
| manual report, which had the same leak before S5.
*/

uses(RefreshDatabase::class);

it('H6 H1 FR-009 a failed anonymous report insert logs neither the reporter id, the coordinates nor the text', function () {
    seedIdentity();
    $citizen = userWithRole(Role::CITIZEN);
    $typeId = (int) DB::table('report_types')->insertGetId([
        'category' => 'الطوارئ المدنية', 'name' => 'حريق', 'responsible_authority' => 'الدفاع المدني',
    ]);
    DB::unprepared(<<<'SQL'
        CREATE FUNCTION h6_refuse_report() RETURNS trigger AS $$
        BEGIN RAISE EXCEPTION 'report store unavailable'; END $$ LANGUAGE plpgsql;
        CREATE TRIGGER h6_refuse_report BEFORE INSERT ON reports FOR EACH ROW EXECUTE FUNCTION h6_refuse_report();
        SQL);
    $logged = [];
    Event::listen(MessageLogged::class, function (MessageLogged $e) use (&$logged): void {
        $logged[] = [$e->level, $e->message, $e->context];
    });

    $this->withHeaders(bearer($citizen))->postJson('/api/v1/me/reports', [
        'report_type_id' => $typeId, 'description' => 'Smoke near the bakery.', 'is_anonymous' => true,
        'location' => ['latitude' => 33.5138, 'longitude' => 36.2765], 'location_text' => 'Mazzeh street 7',
    ])->assertStatus(500)->assertJsonPath('code', 'internal_error');

    $failure = collect($logged)->firstWhere(1, 'database.query_failed');
    expect($failure)->not->toBeNull()
        ->and($failure[0])->toBe('error')
        ->and($failure[2]['sql'])->toStartWith('insert into "reports"')->toContain('?')
        ->and($failure[2]['sqlstate'])->toBe('P0001');

    $text = json_encode($logged, JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR);
    expect($text)->not->toContain($citizen->id)
        ->not->toContain('33.5138')->not->toContain('36.2765')
        ->not->toContain('Smoke near the bakery')->not->toContain('Mazzeh street 7')
        ->not->toContain('report store unavailable');
})->group('FR-009', 'NFR-012', 'NFR-013', 'H6');

it('H6 NFR-012 the logged SQL masks inline literals and numbers but keeps identifiers', function () {
    $sql = 'insert into "reports" ("location", "x1") values (?, ST_GeomFromText(\'POINT(36.2765 33.5138)\', 4326)::geometry) limit 25';

    expect(QueryFailureReport::mask($sql))
        ->toBe('insert into "reports" ("location", "x1") values (?, ST_GeomFromText(?, ?)::geometry) limit ?');
})->group('NFR-012', 'H6');
