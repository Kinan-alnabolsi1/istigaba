<?php

use App\Modules\Identity\Models\Role;
use App\Modules\Notifications\Jobs\DeliverAreaAlert;
use App\Modules\Notifications\Queries\NotificationQuery;
use Database\Seeders\SystemSettingSeeder;
use Illuminate\Broadcasting\BroadcastEvent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;

uses(RefreshDatabase::class);

const ALERTS_URI = '/api/v1/operations/alerts';
const MY_ALERTS_URI = '/api/v1/me/area-alerts';

beforeEach(function () {
    seedIdentity();
    Queue::fake();
    $this->travelTo(now()->startOfSecond());
    $this->actor = userWithRole(Role::DISPATCHER);
    $this->headers = bearer($this->actor);
    $this->alert = ['title' => ' تمرين ', 'hazard_description' => 'Test only', 'center' => ['latitude' => 33.5, 'longitude' => 36.3], 'radius_m' => 1000];
});

it('FR-027 FR-012 NFR-013 snapshots only eligible users, rechecks consent and delivers once after commit', function () {
    $person = function (int $meters, int $age = 0, bool $consent = true, bool $active = true) {
        $u = userWithRole(Role::CITIZEN);
        DB::table('users')->where('id', $u->id)->update(['location_consent' => $consent, 'is_active' => $active,
            'location_updated_at' => now()->subSeconds($age), 'last_known_location' => DB::raw("ST_Project(ST_SetSRID(ST_Point(36.3,33.5),4326)::geography,$meters,0)")]);

        return $u;
    };
    $edge = $person(1000, 900);
    $outside = $person(1002);
    $revoked = $person(500);
    $inactive = $person(20);
    $person(0, 901);
    $person(1, -30);
    $person(0, 0, false);
    $person(0, 0, true, false);
    $res = $this->postJson(ALERTS_URI, $this->alert, $this->headers)->assertCreated()->assertMatchesContract()
        ->assertJsonPath('recipient_count', 3)->assertJsonPath('alert.title', 'تمرين')->assertJsonPath('alert.created_by.id', $this->actor->id);
    $alert = $res->json('alert');
    expect(array_keys($res->json()))->toEqualCanonicalizing(['alert', 'recipient_count']);
    expect($res->content())->not->toContain($edge->id);
    $this->getJson(ALERTS_URI.'/'.$alert['id'], $this->headers)->assertOk()->assertMatchesContract()->assertExactJson($alert);
    $this->getJson(ALERTS_URI, $this->headers)->assertOk()->assertMatchesContract()->assertJsonPath('meta.total', 1);
    $this->assertDatabaseHas('audit_logs', ['entity_id' => $alert['id'], 'action' => 'alert.send', 'actor_id' => $this->actor->id]);
    $this->assertDatabaseCount('notifications', 0);
    DB::table('users')->where('id', $revoked->id)->update(['location_consent' => false]);
    DB::table('users')->where('id', $inactive->id)->update(['is_active' => false]);
    $later = $person(0);
    Queue::assertPushedOn('alerts', DeliverAreaAlert::class);
    foreach (Queue::pushed(DeliverAreaAlert::class) as $job) {
        app()->call([$job, 'handle']);
        app()->call([$job, 'handle']);
    }
    $this->assertDatabaseCount('notifications', 1);
    $n = DB::table('notifications')->sole();
    expect($n->user_id)->toBe($edge->id)->and($n->alert_id)->toBe($alert['id']);
    unset($alert['created_by']);
    foreach ([$outside, $revoked, $later] as $excluded) {
        $this->getJson(MY_ALERTS_URI, bearer($excluded))->assertOk()->assertMatchesContract()->assertJsonPath('meta.total', 0);
    }
    $this->getJson(MY_ALERTS_URI, bearer($edge))->assertOk()->assertMatchesContract()->assertExactJson(['data' => [$alert], 'meta' => ['total' => 1, 'page' => 1, 'per_page' => 25]]);
    $events = Queue::pushed(BroadcastEvent::class)->map(fn ($job) => $job->event)->keyBy(fn ($e) => $e->broadcastAs());
    $received = $events['geographic_alert.received'];
    expect((string) $received->broadcastOn())->toBe('private-user.'.$edge->id)
        ->and($received->broadcastWith()['data'])->toEqual($alert + ['notification_id' => $n->id])
        ->and($events['notification.created']->broadcastWith()['data']['alert_id'])->toBe($alert['id'])
        ->and($events['alert.created']->broadcastWith()['data'])->toEqual(['id' => $alert['id']]);
    DB::table('notifications')->where('id', $n->id)->update(['is_read' => true, 'created_at' => now()->subDays(91)]);
    app(NotificationQuery::class)->purgeReadBefore(now()->toImmutable()->subDays(90));
    $this->getJson(MY_ALERTS_URI, bearer($edge))->assertJsonCount(0, 'data');
})->group('FR-012', 'FR-027', 'NFR-013', 'NFR-010');

it('FR-027 NFR-007 rejects non-dispatchers and malformed input and respects configured caps', function () {
    $this->getJson(MY_ALERTS_URI)->assertUnauthorized()->assertMatchesContract();
    foreach ([Role::CITIZEN, Role::FIELD_UNIT_REPRESENTATIVE, Role::SYSTEM_ADMINISTRATOR] as $role) {
        $h = bearer(userWithRole($role));
        $this->getJson(MY_ALERTS_URI, $h)->assertOk()->assertMatchesContract();
        $this->postJson(ALERTS_URI, $this->alert, $h)->assertForbidden()->assertMatchesContract();
        $this->getJson(ALERTS_URI, $h)->assertForbidden()->assertMatchesContract();
    }
    foreach ([['title' => '  '], ['title' => str_repeat('م', 151)], ['hazard_description' => ' '], ['radius_m' => 0], ['radius_m' => 50001], ['radius_m' => '2'], ['center' => ['latitude' => 91, 'longitude' => 30]], ['center' => ['latitude' => '0', 'longitude' => 0]], ['user_id' => 'spoof']] as $bad) {
        $this->postJson(ALERTS_URI, array_replace($this->alert, $bad), $this->headers)->assertUnprocessable()->assertMatchesContract();
    }
    $this->getJson(ALERTS_URI.'/bad', $this->headers)->assertNotFound()->assertMatchesContract();
    foreach ([MY_ALERTS_URI, ALERTS_URI] as $url) {
        $this->getJson($url.'?per_page=101', $this->headers)->assertBadRequest()->assertMatchesContract();
    }
    $this->assertDatabaseCount('geographic_alerts', 0);
    $this->seed(SystemSettingSeeder::class);
    DB::table('system_settings')->where('key', 'alert_max_radius_m')->update(['value' => '900']);
    $this->postJson(ALERTS_URI, $this->alert, $this->headers)->assertUnprocessable()->assertMatchesContract();
    $this->postJson(ALERTS_URI, array_replace($this->alert, ['radius_m' => 900]), $this->headers)->assertCreated()->assertMatchesContract()->assertJsonPath('recipient_count', 0);
    Queue::assertNotPushed(DeliverAreaAlert::class);
})->group('FR-027', 'NFR-007');

it('NFR-010 FR-027 rolls back alert and audit without queued work', function () {
    DB::beginTransaction();
    try {
        $this->postJson(ALERTS_URI, $this->alert, $this->headers)->assertCreated();
        Queue::assertNothingPushed();
    } finally {
        DB::rollBack();
    }
    $this->assertDatabaseCount('geographic_alerts', 0);
    expect(DB::table('audit_logs')->where('action', 'alert.send')->count())->toBe(0);
    Queue::assertNothingPushed();
})->group('FR-027', 'NFR-010');

it('FR-027 enforces the authenticated quota', function () {
    config(['rate-limits.authenticated.per_minute' => 1]);
    $this->postJson(ALERTS_URI, $this->alert, $this->headers)->assertCreated()->assertMatchesContract();
    $this->postJson(ALERTS_URI, $this->alert, $this->headers)->assertTooManyRequests()->assertHeader('Retry-After')->assertMatchesContract();
    $this->assertDatabaseCount('geographic_alerts', 1);
})->group('FR-027', 'NFR-011');

it('FR-027 respects independent viewing and sending permissions', function () {
    DB::table('role_permissions')->where('role_id', roleIdOf(Role::DISPATCHER))->where('permission_id', DB::table('permissions')->where('code', 'alert.send')->value('id'))->delete();
    $this->postJson(ALERTS_URI, $this->alert, $this->headers)->assertForbidden()->assertMatchesContract();
    $this->getJson(ALERTS_URI, $this->headers)->assertOk()->assertMatchesContract();
})->group('FR-027', 'NFR-007');
