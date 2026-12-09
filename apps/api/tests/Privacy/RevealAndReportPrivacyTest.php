<?php

use App\Modules\Identity\Models\Role;
use App\Modules\Identity\Models\User;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Log\Events\MessageLogged;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Contract\Concerns\ContractValidator;

/*
| S4 complete REST privacy suite for reports (docs/plans/S4.md §2, P2–P7 and P9; P1 is ReportSurfacesPrivacyTest,
| P8 is ReportPrivacyCoverageTest). H1: an anonymous reporter is never identifiable outside the audited reveal;
| H4/H6: the reveal leaves no identity in audit rows, logs, cache, events or queued jobs.
*/

uses(RefreshDatabase::class);

const S4P_REASON = 'False-report investigation requested by the shift supervisor.';

/** @return list<string> the reporter values that must never leak */
function s4pIdentity(User $reporter): array
{
    return [$reporter->id, (string) $reporter->full_name, (string) $reporter->email, (string) $reporter->phone];
}

function s4pAssertNoIdentity(string $text, User $reporter, string $where): void
{
    foreach (s4pIdentity($reporter) as $value) {
        expect(str_contains($text, $value))->toBeFalse("{$where} contains reporter identity value");
    }
}

/** Submits an anonymous multipart report with one JPEG as the reporter (real S3 path). */
function s4pAnonymousReport(object $test, User $reporter): string
{
    $type = (int) (DB::table('report_types')->where('name', 'حريق')->value('id')
        ?? DB::table('report_types')->insertGetId(['category' => 'الطوارئ المدنية', 'name' => 'حريق', 'responsible_authority' => 'الدفاع المدني']));
    $image = imagecreatetruecolor(4, 4);
    ob_start();
    imagejpeg($image);
    $jpeg = (string) ob_get_clean();

    return (string) $test->post('/api/v1/me/reports', [
        'report_type_id' => (string) $type, 'description' => 'Smoke near the bakery.', 'is_anonymous' => '1',
        'location' => ['latitude' => '33.5', 'longitude' => '36.3'],
        'attachments' => [UploadedFile::fake()->createWithContent('photo.jpg', $jpeg)],
    ], bearer($reporter) + ['Accept' => 'application/json', 'Content-Type' => 'multipart/form-data; boundary=s4'])->assertCreated()->json('id');
}

function s4pReveal(object $test, string $reportId, User $caller, array $body = ['reason' => S4P_REASON]): TestResponse
{
    return $test->postJson("/api/v1/admin/reports/{$reportId}/reporter-identity/reveal", $body, bearer($caller));
}

beforeEach(function () {
    seedIdentity();
    Storage::fake('local');
    $this->reporter = userWithRole(Role::CITIZEN, ['full_name' => 'Secret Reporter Name', 'phone' => '+963911111111', 'email' => 'secret.reporter@example.test']);
    $this->report = s4pAnonymousReport($this, $this->reporter);
    $this->admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
});

it('P2 H1 FR-010 FR-009 another citizen never sees an anonymous report of someone else', function () {
    $other = bearer(userWithRole(Role::CITIZEN, ['full_name' => 'Other Citizen']));
    $own = $this->getJson("/api/v1/me/reports/{$this->report}", bearer($this->reporter))->assertOk();
    $download = (string) $own->json('attachments.0.download_url');

    $list = $this->getJson('/api/v1/me/reports', $other)->assertOk()->assertMatchesContract();
    $detail = $this->getJson("/api/v1/me/reports/{$this->report}", $other)->assertNotFound()->assertMatchesContract();
    $file = $this->get($download, $other)->assertNotFound();

    expect($list->json('data'))->toBe([]);
    foreach ([$list, $detail, $file] as $response) {
        s4pAssertNoIdentity((string) $response->getContent(), $this->reporter, 'citizen response');
        expect((string) $response->getContent())->not->toContain('Smoke near the bakery');
    }
})->group('FR-009', 'FR-010', 'NFR-013', 'NFR-016');

it('P3 H1 FR-009 dispatcher error responses about an anonymous report carry no identity', function () {
    $dispatcher = bearer(userWithRole(Role::DISPATCHER));
    $attachmentId = (string) DB::table('report_attachments')->where('report_id', $this->report)->value('id');
    $otherReport = s4pAnonymousReport($this, userWithRole(Role::CITIZEN));

    $responses = [
        $this->getJson("/api/v1/operations/reports/{$otherReport}/attachments/{$attachmentId}", $dispatcher),
        $this->getJson('/api/v1/operations/reports/'.Str::uuid(), $dispatcher),
        $this->getJson('/api/v1/operations/reports?status=nonsense', $dispatcher),
        $this->getJson('/api/v1/operations/reports?per_page=1000', $dispatcher),
    ];

    expect(array_map(fn (TestResponse $r) => $r->status() >= 400, $responses))->toBe([true, true, true, true]);
    foreach ($responses as $response) {
        s4pAssertNoIdentity((string) $response->getContent(), $this->reporter, 'dispatcher error');
    }
})->group('FR-009', 'NFR-013');

it('P4 H1 H4 FR-037 after a reveal the audit log holds the admin, report and reason but never the reporter identity', function () {
    s4pReveal($this, $this->report, $this->admin)->assertOk();
    s4pReveal($this, $this->report, userWithRole(Role::DISPATCHER))->assertForbidden();

    $all = $this->getJson('/api/v1/admin/audit-logs?per_page=100', bearer($this->admin))->assertOk()->assertMatchesContract();
    $reveals = $this->getJson('/api/v1/admin/audit-logs?action=identity.reveal', bearer($this->admin))->assertOk()->assertMatchesContract();

    expect($reveals->json('data'))->toHaveCount(1)
        ->and($reveals->json('data.0.entity_id'))->toBe($this->report)
        ->and($reveals->json('data.0.reason'))->toBe(S4P_REASON)
        ->and($reveals->json('data.0.actor.id'))->toBe($this->admin->id)
        ->and($reveals->json('data.0.old_value'))->toBeNull()
        ->and($reveals->json('data.0.new_value'))->toBeNull();
    s4pAssertNoIdentity((string) $all->getContent(), $this->reporter, 'audit log list');
    s4pAssertNoIdentity(json_encode(DB::table('audit_logs')->get()->all(), JSON_UNESCAPED_UNICODE) ?: '', $this->reporter, 'audit_logs table');
})->group('FR-037', 'NFR-010', 'NFR-013', 'H4');

it('P5 H1 FR-037 no failed reveal response carries the identity', function () {
    $named = (string) Str::uuid();
    DB::table('reports')->insert([
        'id' => $named, 'reporter_id' => $this->reporter->id, 'report_type_id' => DB::table('report_types')->value('id'),
        'source' => 'manual', 'is_anonymous' => false, 'description' => 'Named report', 'current_status' => 'received',
        'created_at' => now(), 'updated_at' => now(),
    ]);
    config(['rate-limits.identity_reveal.per_hour' => 3]);
    $limitedAdmin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    for ($i = 0; $i < 3; $i++) {
        s4pReveal($this, $named, $limitedAdmin)->assertStatus(409);
    }

    $responses = [
        401 => $this->postJson("/api/v1/admin/reports/{$this->report}/reporter-identity/reveal", ['reason' => S4P_REASON]),
        403 => s4pReveal($this, $this->report, userWithRole(Role::DISPATCHER)),
        404 => s4pReveal($this, (string) Str::uuid(), $this->admin),
        409 => s4pReveal($this, $named, $this->admin),
        422 => s4pReveal($this, $this->report, $this->admin, ['reason' => ' ']),
        429 => s4pReveal($this, $this->report, $limitedAdmin),
    ];

    foreach ($responses as $status => $response) {
        $response->assertStatus($status);
        s4pAssertNoIdentity((string) $response->getContent(), $this->reporter, "reveal {$status}");
        s4pAssertNoIdentity(json_encode($response->headers->all()) ?: '', $this->reporter, "reveal {$status} headers");
        expect((string) $response->headers->get('Cache-Control'))->toContain('no-store');
    }
})->group('FR-037', 'NFR-013', 'NFR-016');

it('P6 H6 FR-037 a reveal, successful or failed, logs neither the identity nor the reason', function () {
    $logged = [];
    Event::listen(MessageLogged::class, function (MessageLogged $e) use (&$logged): void {
        $context = array_map(fn ($v) => $v instanceof Throwable ? get_class($v).': '.$v->getMessage() : $v, $e->context);
        $logged[] = $e->message.' '.json_encode($context, JSON_UNESCAPED_UNICODE);
    });

    s4pReveal($this, $this->report, $this->admin)->assertOk();
    s4pReveal($this, $this->report, userWithRole(Role::CITIZEN))->assertForbidden();
    DB::unprepared(<<<'SQL'
        CREATE FUNCTION s4p_refuse_reveal_audit() RETURNS trigger AS $$
        BEGIN
            IF NEW.action = 'identity.reveal' THEN RAISE EXCEPTION 'audit store unavailable'; END IF;
            RETURN NEW;
        END $$ LANGUAGE plpgsql;
        CREATE TRIGGER s4p_refuse_reveal_audit BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION s4p_refuse_reveal_audit();
        SQL);
    s4pReveal($this, $this->report, $this->admin)->assertStatus(500);

    expect($logged)->not->toBe([]); // the Citizen attempt line and the 500 report prove the listener works
    $text = implode("\n", $logged);
    s4pAssertNoIdentity($text, $this->reporter, 'log output');
    expect($text)->not->toContain(S4P_REASON);
})->group('FR-037', 'NFR-012', 'H6');

it('P7 H1 FR-037 a reveal dispatches no broadcastable event, queues no job and caches no identity', function () {
    Queue::fake();
    $events = [];
    Event::listen('*', function (string $name, array $payload) use (&$events): void {
        $events[] = [$name, $payload];
    });

    s4pReveal($this, $this->report, $this->admin)->assertOk();

    foreach ($events as [$name, $payload]) {
        foreach ($payload as $event) {
            expect($event instanceof ShouldBroadcast)->toBeFalse("{$name} is broadcastable");
        }
        if (! str_starts_with($name, 'App\\') && ! str_starts_with($name, 'eloquent.')) {
            continue; // framework query and HTTP-lifecycle events stay in process; logs are P6, the response is P5
        }
        s4pAssertNoIdentity($name.json_encode(array_map(fn ($p) => is_object($p) ? get_object_vars($p) : $p, $payload), JSON_PARTIAL_OUTPUT_ON_ERROR), $this->reporter, "event {$name}");
    }
    Queue::assertNothingPushed();

    $store = Cache::store()->getStore();
    $storage = (new ReflectionProperty($store, 'storage'))->getValue($store);
    s4pAssertNoIdentity(serialize($storage), $this->reporter, 'cache');
})->group('FR-037', 'NFR-013', 'NFR-016');

it('P9 H1 FR-037 RevealedIdentity is referenced by exactly one contract operation, the audited reveal', function () {
    $document = ContractValidator::document();
    $users = [];
    foreach ($document['paths'] as $path => $methods) {
        foreach ($methods as $method => $operation) {
            if (is_array($operation) && str_contains((string) json_encode($operation, JSON_UNESCAPED_SLASHES), '#/components/schemas/RevealedIdentity"')) {
                $users[] = $operation['operationId'];
            }
        }
    }
    $schemas = array_keys(array_filter(
        $document['components']['schemas'],
        fn ($schema, $name) => $name !== 'RevealedIdentity' && str_contains((string) json_encode($schema, JSON_UNESCAPED_SLASHES), '#/components/schemas/RevealedIdentity"'),
        ARRAY_FILTER_USE_BOTH,
    ));

    expect($users)->toBe(['revealAnonymousReporterIdentity'])->and($schemas)->toBe([]);
})->group('FR-037', 'FR-009', 'NFR-016');
