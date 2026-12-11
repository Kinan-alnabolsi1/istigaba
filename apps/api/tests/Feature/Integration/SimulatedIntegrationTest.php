<?php

use App\Modules\Identity\Models\Role;
use App\Modules\Integration\Gateways\AuthorityGateway;
use App\Modules\Integration\Gateways\SimulatedAuthorityGateway;
use App\Modules\Integration\Jobs\ExchangeWithSimulatedAuthority;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    $this->dispatcher = userWithRole(Role::DISPATCHER);
    $this->citizen = userWithRole(Role::CITIZEN, ['full_name' => 'Sara Ahmad', 'phone' => '+963900000222', 'email' => 'sara@example.test']);
    $this->type = insertReportType('سرقة', 'البلاغات الأمنية', 'الشرطة');
    $this->unit = newFieldUnit('Bab Touma Police 4', 'شرطة');
});

function s7AssignFor(object $test, bool $anonymous = false): array
{
    $id = insertReport($test->citizen, $test->type, ['current_status' => 'under_review', 'is_anonymous' => $anonymous, 'severity' => 'high', 'point' => [33.51, 36.31], 'description' => 'Sara Ahmad saw two men']);
    $a = $test->postJson("/api/v1/operations/reports/{$id}/assignments", ['field_unit_id' => $test->unit], bearer($test->dispatcher))->assertCreated()->json('assignment.id');

    return [$id, $a];
}

it('FR-039 every assignment is exchanged with the simulated authority of its report type and logged', function () {
    Http::preventStrayRequests();
    [$id, $a] = s7AssignFor($this);

    $row = DB::table('simulated_integration_logs')->sole();
    $request = json_decode((string) $row->request_payload, true);
    $response = json_decode((string) $row->response_payload, true);
    expect($row->assignment_id)->toBe($a)->and($row->authority)->toBe('الشرطة')
        ->and($request)->toMatchArray(['assignment_id' => $a, 'report_id' => $id, 'severity' => 'high', 'status' => 'assigned',
            'report_type' => ['category' => 'البلاغات الأمنية', 'name' => 'سرقة'], 'field_unit' => ['name' => 'Bab Touma Police 4', 'unit_type' => 'شرطة']])
        ->and($response)->toMatchArray(['status' => 'received', 'simulated' => true])
        ->and($response['reference'])->toStartWith('SIM-');
})->group('FR-039');

it('FR-039 H1 the payload never carries a reporter field, for anonymous and identified reports', function (bool $anonymous) {
    s7AssignFor($this, $anonymous);

    $stored = (string) DB::table('simulated_integration_logs')->value('request_payload');
    expect($stored)->not->toContain($this->citizen->id)->not->toContain('Sara')->not->toContain('+963900000222')->not->toContain('sara@example.test')
        ->and(json_decode($stored, true))->not->toHaveKeys(['reporter', 'reporter_id', 'description', 'is_anonymous']);
})->with([false, true])->group('FR-039', 'H1', 'NFR-013');

it('FR-039 the exchange runs only after the commit and a reassignment logs the new assignment', function () {
    Queue::fake();
    [$id] = s7AssignFor($this);
    Queue::assertPushed(ExchangeWithSimulatedAuthority::class, fn ($job) => $job->afterCommit === true && $job->queue === 'default');

    DB::table('assignments')->update(['mission_status' => 'en_route']);
    DB::table('reports')->where('id', $id)->update(['current_status' => 'en_route']);
    $b = $this->postJson("/api/v1/operations/reports/{$id}/assignments/active/reassign", ['field_unit_id' => newFieldUnit('Second')], bearer($this->dispatcher))->assertCreated()->json('assignment.id');
    Queue::assertPushed(ExchangeWithSimulatedAuthority::class, fn ($job) => $job->assignmentId === $b);
})->group('FR-039');

it('FR-039 FUT-005 the gateway is replaceable and a failing one never breaks the assignment', function () {
    expect(app(AuthorityGateway::class))->toBeInstanceOf(SimulatedAuthorityGateway::class);
    app()->bind(AuthorityGateway::class, fn () => new class implements AuthorityGateway
    {
        public function send(string $authority, array $payload): array
        {
            throw new RuntimeException('authority down');
        }
    });

    [$id] = s7AssignFor($this);

    expect(DB::table('reports')->where('id', $id)->value('current_status'))->toBe('assigned')
        ->and(DB::table('simulated_integration_logs')->count())->toBe(0);
})->group('FR-039');

it('FR-039 an administrator with audit.view lists the log newest first, filtered by assignment', function () {
    [, $first] = s7AssignFor($this);
    $this->travel(1)->minutes();
    [, $second] = s7AssignFor($this);
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);

    $all = $this->getJson('/api/v1/admin/simulated-integration-logs', bearer($admin))->assertOk()->assertMatchesContract();
    expect(array_column($all->json('data'), 'assignment_id'))->toBe([$second, $first])
        ->and($all->json('meta'))->toBe(['page' => 1, 'per_page' => 25, 'total' => 2]);
    $this->getJson("/api/v1/admin/simulated-integration-logs?assignment_id={$first}", bearer($admin))->assertOk()->assertJsonCount(1, 'data');
    $this->getJson('/api/v1/admin/simulated-integration-logs?assignment_id=x', bearer($admin))->assertStatus(400)->assertMatchesContract();
    $this->getJson('/api/v1/admin/simulated-integration-logs', bearer($this->dispatcher))->assertForbidden();
    $this->getJson('/api/v1/admin/simulated-integration-logs')->assertUnauthorized();
})->group('FR-039', 'NFR-007');
