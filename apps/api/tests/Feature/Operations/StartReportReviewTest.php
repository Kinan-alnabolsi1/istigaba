<?php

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
    $this->dispatcher = userWithRole(Role::DISPATCHER, ['full_name' => 'Layla Haddad']);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->type = insertReportType();
});

it('FR-023 starts the review: received becomes under_review with a timeline row by the dispatcher', function () {
    $id = insertReport($this->citizen, $this->type);

    $response = $this->postJson("/api/v1/operations/reports/{$id}/review", [], bearer($this->dispatcher))
        ->assertOk()->assertMatchesContract();

    expect($response->json('status'))->toBe('under_review')
        ->and(DB::table('reports')->where('id', $id)->value('current_status'))->toBe('under_review');
    $last = $response->json('timeline.1');
    expect($last)->toMatchArray(['status' => 'under_review', 'changed_by_role' => 'Dispatcher', 'note' => null])
        ->and($last['changed_by'])->toBe(['id' => $this->dispatcher->id, 'full_name' => 'Layla Haddad']);
})->group('FR-023');

it('FR-038 FR-011 starting the review notifies the reporter, also for an anonymous report', function (bool $anonymous) {
    Event::fake([NotificationCreated::class, ReportStatusChanged::class, ReporterReportStatusChanged::class]);
    $id = insertReport($this->citizen, $this->type, ['is_anonymous' => $anonymous]);

    $this->postJson("/api/v1/operations/reports/{$id}/review", [], bearer($this->dispatcher))->assertOk();

    $row = DB::table('notifications')->where('user_id', $this->citizen->id)->sole();
    expect($row->type)->toBe('status_update')->and($row->report_id)->toBe($id)->and($row->is_read)->toBeFalse()
        ->and($row->title)->toBe(trans('notifications.status_update.under_review.title', [], 'ar'));
    Event::assertDispatched(NotificationCreated::class);
    Event::assertDispatched(ReportStatusChanged::class, fn (ReportStatusChanged $e) => $e->broadcastWith()['data']['status'] === 'under_review'
        && $e->broadcastWith()['data']['previous_status'] === 'received');
    Event::assertDispatched(ReporterReportStatusChanged::class);
})->with([false, true])->group('FR-038', 'FR-011', 'FR-023');

it('FR-023 a repeated review is a 200 no-op: no new row, notification or event', function () {
    $id = insertReport($this->citizen, $this->type);
    $this->postJson("/api/v1/operations/reports/{$id}/review", [], bearer($this->dispatcher))->assertOk();
    Event::fake([NotificationCreated::class, ReportStatusChanged::class, ReporterReportStatusChanged::class]);

    $this->postJson("/api/v1/operations/reports/{$id}/review", [], bearer($this->dispatcher))->assertOk()->assertMatchesContract()
        ->assertJsonPath('status', 'under_review');

    expect(DB::table('report_timeline')->where('report_id', $id)->count())->toBe(2)
        ->and(DB::table('notifications')->count())->toBe(1);
    Event::assertNotDispatched(ReportStatusChanged::class);
    Event::assertNotDispatched(NotificationCreated::class);
})->group('FR-023');

it('FR-023 any later state is 409 invalid_state_transition and changes nothing', function (string $status) {
    $id = insertReport($this->citizen, $this->type, ['current_status' => $status]);

    $this->postJson("/api/v1/operations/reports/{$id}/review", [], bearer($this->dispatcher))
        ->assertStatus(409)->assertMatchesContract()->assertJsonPath('code', 'invalid_state_transition');

    expect(DB::table('reports')->where('id', $id)->value('current_status'))->toBe($status)
        ->and(DB::table('notifications')->count())->toBe(0);
})->with(['assigned', 'en_route', 'on_site', 'mission_completed', 'closed'])->group('FR-023');

it('FR-023 an unknown or malformed report id is 404', function () {
    $this->postJson('/api/v1/operations/reports/'.Str::uuid().'/review', [], bearer($this->dispatcher))
        ->assertNotFound()->assertMatchesContract();
    $this->postJson('/api/v1/operations/reports/nope/review', [], bearer($this->dispatcher))->assertNotFound();
})->group('FR-023');

it('NFR-007 only a dispatcher with report.review may start a review', function () {
    $id = insertReport($this->citizen, $this->type);
    $this->postJson("/api/v1/operations/reports/{$id}/review", [], bearer($this->citizen))->assertForbidden()->assertMatchesContract();
    $this->postJson("/api/v1/operations/reports/{$id}/review", [], bearer(userWithRole(Role::SYSTEM_ADMINISTRATOR)))->assertForbidden();
    $this->postJson("/api/v1/operations/reports/{$id}/review")->assertUnauthorized();
    DB::table('role_permissions')->where('role_id', roleIdOf(Role::DISPATCHER))
        ->where('permission_id', DB::table('permissions')->where('code', 'report.review')->value('id'))->delete();
    $this->postJson("/api/v1/operations/reports/{$id}/review", [], bearer(userWithRole(Role::DISPATCHER)))->assertForbidden();
})->group('NFR-007', 'FR-023');
