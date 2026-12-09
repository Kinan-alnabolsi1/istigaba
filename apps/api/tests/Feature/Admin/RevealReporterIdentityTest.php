<?php

use App\Modules\Audit\Models\AuditLog;
use App\Modules\Identity\Models\Role;
use App\Modules\Identity\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/*
| FR-037 revealAnonymousReporterIdentity (docs/plans/S4.md §1–§2, H1, H4, D-29, owner decisions Q1–Q3):
| System Administrator + identity.reveal only, mandatory non-blank reason of at most 1000 characters,
| reveal and audit row are atomic, the identity never enters the audit row, no-store on every response,
| failed attempts recorded as identity.reveal_failed (staff) or one log line (Citizen).
*/

uses(RefreshDatabase::class);

function s4Report(User $reporter, bool $anonymous = true): string
{
    $type = (int) (DB::table('report_types')->where('name', 'حريق')->value('id')
        ?? DB::table('report_types')->insertGetId(['category' => 'الطوارئ المدنية', 'name' => 'حريق', 'responsible_authority' => 'الدفاع المدني']));
    $id = (string) Str::uuid();
    DB::table('reports')->insert([
        'id' => $id, 'reporter_id' => $reporter->id, 'report_type_id' => $type, 'source' => 'manual',
        'is_anonymous' => $anonymous, 'description' => 'Smoke near the bakery.', 'current_status' => 'received',
        'created_at' => now(), 'updated_at' => now(),
    ]);
    DB::table('report_timeline')->insert(['report_id' => $id, 'status' => 'received', 'changed_at' => now()]);

    return $id;
}

function s4RevealPath(string $reportId): string
{
    return "/api/v1/admin/reports/{$reportId}/reporter-identity/reveal";
}

const S4_REASON = 'Suspected repeated false reporting; requested in writing by the shift supervisor.';

beforeEach(function () {
    seedIdentity();
    $this->admin = userWithRole(Role::SYSTEM_ADMINISTRATOR, ['full_name' => 'Nader Admin']);
    $this->reporter = userWithRole(Role::CITIZEN, ['full_name' => 'Wasim Hidden', 'email' => 'wasim.hidden@example.test', 'phone' => '+963933000114']);
    $this->report = s4Report($this->reporter);
});

// ---- success --------------------------------------------------------------------------------------

it('FR-037 an administrator with identity.reveal gets the reporter identity with Cache-Control no-store', function () {
    $response = $this->postJson(s4RevealPath($this->report), ['reason' => S4_REASON], bearer($this->admin))
        ->assertOk()->assertMatchesContract();

    expect($response->json('report_id'))->toBe($this->report)
        ->and($response->json('reporter'))->toBe([
            'id' => $this->reporter->id, 'full_name' => 'Wasim Hidden', 'email' => 'wasim.hidden@example.test', 'phone' => '+963933000114',
        ])
        ->and((string) $response->headers->get('Cache-Control'))->toContain('no-store');
})->group('FR-037', 'FR-009', 'NFR-016');

it('FR-037 a reporter without a phone number is revealed with phone null', function () {
    $noPhone = userWithRole(Role::CITIZEN, ['phone' => null]);
    $this->postJson(s4RevealPath(s4Report($noPhone)), ['reason' => S4_REASON], bearer($this->admin))
        ->assertOk()->assertMatchesContract()->assertJsonPath('reporter.phone', null);
})->group('FR-037');

it('FR-037 NFR-010 H4 the reveal writes one identity.reveal audit row that holds no identity', function () {
    $response = $this->postJson(s4RevealPath($this->report), ['reason' => '  '.S4_REASON.'  '], bearer($this->admin))
        ->assertOk();

    $rows = AuditLog::query()->where('action', 'identity.reveal')->get();
    expect($rows)->toHaveCount(1);
    $row = $rows->first();
    expect($row->actor_id)->toBe($this->admin->id)
        ->and($row->entity_type)->toBe('report')
        ->and($row->entity_id)->toBe($this->report)
        ->and($row->reason)->toBe(S4_REASON)
        ->and($row->ip_address)->toBe('127.0.0.1')
        ->and($row->old_value)->toBeNull()
        ->and($row->new_value)->toBeNull()
        ->and($response->json('audit_log_id'))->toBe($row->id)
        ->and(strtotime((string) $response->json('revealed_at')))->toBe($row->created_at?->getTimestamp());

    $stored = json_encode(DB::table('audit_logs')->get()->all(), JSON_UNESCAPED_UNICODE);
    foreach ([$this->reporter->id, 'Wasim Hidden', 'wasim.hidden@example.test', '+963933000114'] as $identity) {
        expect($stored)->not->toContain($identity);
    }
})->group('FR-037', 'NFR-010', 'H4');

it('FR-037 H4 if the audit row cannot be written nothing is revealed and nothing is committed', function () {
    DB::unprepared(<<<'SQL'
        CREATE FUNCTION s4_refuse_reveal_audit() RETURNS trigger AS $$
        BEGIN
            IF NEW.action = 'identity.reveal' THEN RAISE EXCEPTION 'audit store unavailable'; END IF;
            RETURN NEW;
        END $$ LANGUAGE plpgsql;
        CREATE TRIGGER s4_refuse_reveal_audit BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION s4_refuse_reveal_audit();
        SQL);

    $response = $this->postJson(s4RevealPath($this->report), ['reason' => S4_REASON], bearer($this->admin))
        ->assertStatus(500)->assertJsonPath('code', 'internal_error');

    foreach ([$this->reporter->id, 'Wasim Hidden', 'wasim.hidden@example.test', '+963933000114'] as $identity) {
        expect((string) $response->getContent())->not->toContain($identity);
    }
    expect(AuditLog::query()->where('action', 'identity.reveal')->count())->toBe(0)
        ->and((string) $response->headers->get('Cache-Control'))->toContain('no-store');
})->group('FR-037', 'H4');

// ---- validation (Q3: non-blank, at most 1000 characters) -------------------------------------------

it('FR-037 the reason is mandatory, non-blank and at most 1000 characters', function (mixed $body) {
    $this->postJson(s4RevealPath($this->report), $body, bearer($this->admin))
        ->assertUnprocessable()->assertJsonPath('code', 'validation_failed')->assertMatchesContract();

    expect(AuditLog::query()->where('action', 'identity.reveal')->count())->toBe(0);
})->with([
    'missing' => [[]],
    'empty' => [['reason' => '']],
    'whitespace only' => [['reason' => "   \t  "]],
    'not a string' => [['reason' => 42]],
    '1001 characters' => [['reason' => str_repeat('ع', 1001)]],
    'unknown field' => [['reason' => S4_REASON, 'report_id' => 'x']],
])->group('FR-037');

it('FR-037 a reason of exactly 1000 characters (multibyte) is accepted', function () {
    $this->postJson(s4RevealPath($this->report), ['reason' => str_repeat('ع', 1000)], bearer($this->admin))
        ->assertOk()->assertMatchesContract();
})->group('FR-037');

// ---- report state ----------------------------------------------------------------------------------

it('FR-037 a report that is not anonymous is 409 report_not_anonymous in Arabic and English', function () {
    $named = s4Report($this->reporter, anonymous: false);

    $ar = $this->postJson(s4RevealPath($named), ['reason' => S4_REASON], bearer($this->admin) + ['Accept-Language' => 'ar'])
        ->assertStatus(409)->assertJsonPath('code', 'report_not_anonymous')->assertMatchesContract();
    $en = $this->postJson(s4RevealPath($named), ['reason' => S4_REASON], bearer($this->admin) + ['Accept-Language' => 'en'])
        ->assertStatus(409)->assertJsonPath('code', 'report_not_anonymous');

    expect($ar->json('message'))->toBe(trans('errors.report_not_anonymous', [], 'ar'))
        ->and($en->json('message'))->toBe(trans('errors.report_not_anonymous', [], 'en'))
        ->and(AuditLog::query()->where('action', 'identity.reveal')->count())->toBe(0);
})->group('FR-037');

it('FR-037 an unknown or malformed report id is 404', function (string $id) {
    $this->postJson(s4RevealPath($id), ['reason' => S4_REASON], bearer($this->admin))
        ->assertNotFound()->assertJsonPath('code', 'not_found');
})->with(['unknown uuid' => '7b0e8a3c-1d2f-4a5b-9c8d-0e1f2a3b4c5d', 'not a uuid' => 'abc'])->group('FR-037');

// ---- authorization (NFR-007) -----------------------------------------------------------------------

it('FR-037 NFR-007 no other role may reveal an identity', function (string $role) {
    $this->postJson(s4RevealPath($this->report), ['reason' => S4_REASON], bearer(userWithRole($role)))
        ->assertForbidden()->assertJsonPath('code', 'forbidden')->assertMatchesContract();
})->with([Role::DISPATCHER, Role::FIELD_UNIT_REPRESENTATIVE, Role::CITIZEN])->group('FR-037', 'NFR-007', 'NFR-016');

it('FR-037 NFR-007 D-08 an administrator whose role lost identity.reveal is refused', function () {
    $permission = (int) DB::table('permissions')->where('code', 'identity.reveal')->value('id');
    DB::table('role_permissions')->where('role_id', roleIdOf(Role::SYSTEM_ADMINISTRATOR))->where('permission_id', $permission)->delete();

    $this->postJson(s4RevealPath($this->report), ['reason' => S4_REASON], bearer($this->admin))->assertForbidden();
})->group('FR-037', 'NFR-007');

it('FR-037 the reveal needs authentication and the reporter themself cannot use it', function () {
    $this->postJson(s4RevealPath($this->report), ['reason' => S4_REASON])->assertUnauthorized();
    $this->postJson(s4RevealPath($this->report), ['reason' => S4_REASON], bearer($this->reporter))->assertForbidden();
})->group('FR-037', 'NFR-007');

// ---- rate limit (NFR-011: 10 per hour per administrator) -------------------------------------------

it('NFR-011 FR-037 the eleventh reveal within an hour is 429 rate_limited with Retry-After', function () {
    for ($i = 0; $i < 10; $i++) {
        $this->postJson(s4RevealPath($this->report), ['reason' => S4_REASON], bearer($this->admin))->assertOk();
    }

    $this->postJson(s4RevealPath($this->report), ['reason' => S4_REASON], bearer($this->admin))
        ->assertStatus(429)->assertJsonPath('code', 'rate_limited')->assertHeader('Retry-After')->assertMatchesContract();
    expect(AuditLog::query()->where('action', 'identity.reveal')->count())->toBe(10);
})->group('NFR-011', 'FR-037');

// ---- no-store on every response --------------------------------------------------------------------

it('FR-037 NFR-016 every response of the reveal route is Cache-Control no-store', function () {
    $named = s4Report($this->reporter, anonymous: false);
    $responses = [
        $this->postJson(s4RevealPath($this->report), ['reason' => S4_REASON], bearer($this->admin)),
        $this->postJson(s4RevealPath($this->report), ['reason' => ' '], bearer($this->admin)),
        $this->postJson(s4RevealPath($named), ['reason' => S4_REASON], bearer($this->admin)),
        $this->postJson(s4RevealPath((string) Str::uuid()), ['reason' => S4_REASON], bearer($this->admin)),
        $this->postJson(s4RevealPath($this->report), ['reason' => S4_REASON], bearer(userWithRole(Role::DISPATCHER))),
        $this->postJson(s4RevealPath($this->report), ['reason' => S4_REASON]),
    ];

    expect(array_map(fn ($r) => $r->status(), $responses))->toBe([200, 422, 409, 404, 403, 401]);
    foreach ($responses as $response) {
        expect((string) $response->headers->get('Cache-Control'))->toContain('no-store');
    }
})->group('FR-037', 'NFR-016');

// ---- failed attempts (D-29, owner decision Q1) -----------------------------------------------------

it('D-29 FR-037 a staff attempt that fails is recorded as identity.reveal_failed with its outcome', function () {
    $dispatcher = userWithRole(Role::DISPATCHER);
    $named = s4Report($this->reporter, anonymous: false);
    $unknown = (string) Str::uuid();

    $this->postJson(s4RevealPath($this->report), ['reason' => 'Dispatcher curiosity'], bearer($dispatcher))->assertForbidden();
    $this->postJson(s4RevealPath($named), ['reason' => S4_REASON], bearer($this->admin))->assertStatus(409);
    $this->postJson(s4RevealPath($unknown), ['reason' => S4_REASON], bearer($this->admin))->assertNotFound();
    $this->postJson(s4RevealPath('abc'), ['reason' => S4_REASON], bearer($this->admin))->assertNotFound();
    $this->postJson(s4RevealPath($this->report), ['reason' => str_repeat('x', 1001)], bearer($this->admin))->assertUnprocessable();

    $rows = AuditLog::query()->where('action', 'identity.reveal_failed')->orderBy('id')->get();
    expect($rows->map(fn (AuditLog $r) => [$r->actor_id, $r->entity_type, $r->entity_id, $r->reason, $r->new_value, $r->old_value])->all())->toBe([
        [$dispatcher->id, 'report', $this->report, 'Dispatcher curiosity', ['outcome' => 'forbidden'], null],
        [$this->admin->id, 'report', $named, S4_REASON, ['outcome' => 'report_not_anonymous'], null],
        [$this->admin->id, 'report', $unknown, S4_REASON, ['outcome' => 'not_found'], null],
        [$this->admin->id, 'report', null, S4_REASON, ['outcome' => 'not_found'], null],
        [$this->admin->id, 'report', $this->report, null, ['outcome' => 'validation_failed'], null],
    ])->and($rows->pluck('ip_address')->unique()->all())->toBe(['127.0.0.1'])
        ->and(AuditLog::query()->where('action', 'identity.reveal')->count())->toBe(0);
})->group('D-29', 'FR-037', 'NFR-010');

it('D-29 FR-037 a rate-limited attempt is recorded too', function () {
    config(['rate-limits.identity_reveal.per_hour' => 1]);
    $this->postJson(s4RevealPath($this->report), ['reason' => S4_REASON], bearer($this->admin))->assertOk();
    $this->postJson(s4RevealPath($this->report), ['reason' => S4_REASON], bearer($this->admin))->assertStatus(429);

    expect(AuditLog::query()->where('action', 'identity.reveal_failed')->value('new_value'))->toBe(['outcome' => 'rate_limited']);
})->group('D-29', 'FR-037', 'NFR-011');

it('D-29 H1 a Citizen attempt writes no audit row about the report, only one log line without report or reason', function () {
    Log::spy();
    $citizen = userWithRole(Role::CITIZEN);

    $this->postJson(s4RevealPath($this->report), ['reason' => 'Who reported me?'], bearer($citizen))->assertForbidden();

    expect(AuditLog::query()->count())->toBe(0);
    Log::shouldHaveReceived('warning')->once()->withArgs(function (string $message, array $context) use ($citizen): bool {
        $flat = $message.json_encode($context);

        return $message === 'identity.reveal_failed'
            && $context === ['user_id' => $citizen->id, 'status' => 403]
            && ! str_contains($flat, $this->report) && ! str_contains($flat, 'Who reported me?');
    });
})->group('D-29', 'H1', 'FR-037');

it('D-29 an unauthenticated attempt is not recorded', function () {
    $this->postJson(s4RevealPath($this->report), ['reason' => S4_REASON])->assertUnauthorized();

    expect(AuditLog::query()->count())->toBe(0);
})->group('D-29', 'FR-037');

it('D-29 H1 failed-attempt rows and their responses never contain the reporter identity', function () {
    $this->postJson(s4RevealPath($this->report), ['reason' => S4_REASON], bearer(userWithRole(Role::DISPATCHER)))->assertForbidden();
    $this->postJson(s4RevealPath($this->report), ['reason' => ''], bearer($this->admin))->assertUnprocessable();

    $stored = json_encode(DB::table('audit_logs')->get()->all(), JSON_UNESCAPED_UNICODE);
    foreach ([$this->reporter->id, 'Wasim Hidden', 'wasim.hidden@example.test', '+963933000114'] as $identity) {
        expect($stored)->not->toContain($identity);
    }
})->group('D-29', 'H1', 'FR-037');
