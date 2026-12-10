<?php

use App\Modules\Identity\Models\Role;
use App\Modules\Identity\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

/** @param array<string, mixed> $attributes */
function s6Notification(User $user, array $attributes = []): string
{
    $id = (string) Str::uuid();
    DB::table('notifications')->insert($attributes + [
        'id' => $id, 'user_id' => $user->id, 'type' => 'status_update', 'title' => 'بلاغك قيد المراجعة',
        'body' => null, 'is_read' => false, 'created_at' => now(),
    ]);

    return $id;
}

beforeEach(function () {
    seedIdentity();
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->other = userWithRole(Role::CITIZEN);
});

it('FR-011 lists only my notifications, newest first, with the unread count', function () {
    $old = s6Notification($this->citizen, ['created_at' => now()->subHour(), 'is_read' => true]);
    $new = s6Notification($this->citizen, ['type' => 'closure', 'title' => 'تم إغلاق بلاغك', 'body' => 'مكرر']);
    s6Notification($this->other);

    $response = $this->getJson('/api/v1/me/notifications', bearer($this->citizen) + ['Accept-Language' => 'ar'])->assertOk()->assertMatchesContract();

    expect(array_column($response->json('data'), 'id'))->toBe([$new, $old])
        ->and($response->json('meta.unread_count'))->toBe(1)
        ->and($response->json('meta.total'))->toBe(2)
        ->and($response->json('data.0'))->toMatchArray(['type' => 'closure', 'title' => 'تم إغلاق بلاغك', 'body' => 'مكرر', 'is_read' => false, 'report_id' => null, 'alert_id' => null]);
})->group('FR-011', 'FR-038');

it('FR-011 filters by read state and type; the unread count ignores the filters', function () {
    s6Notification($this->citizen, ['is_read' => true]);
    $closure = s6Notification($this->citizen, ['type' => 'closure']);
    s6Notification($this->citizen);

    $unread = $this->getJson('/api/v1/me/notifications?is_read=false', bearer($this->citizen))->assertOk()->assertMatchesContract();
    expect($unread->json('meta.total'))->toBe(2)->and($unread->json('meta.unread_count'))->toBe(2);

    $byType = $this->getJson('/api/v1/me/notifications?type=closure', bearer($this->citizen))->assertOk();
    expect(array_column($byType->json('data'), 'id'))->toBe([$closure])->and($byType->json('meta.unread_count'))->toBe(2);

    $this->getJson('/api/v1/me/notifications?type=chat', bearer($this->citizen))->assertStatus(400)->assertMatchesContract();
    $this->getJson('/api/v1/me/notifications?is_read=maybe', bearer($this->citizen))->assertStatus(400);
})->group('FR-011');

it('FR-011 paginates with page and per_page', function () {
    foreach (range(1, 3) as $i) {
        s6Notification($this->citizen, ['created_at' => now()->subMinutes($i)]);
    }

    $page = $this->getJson('/api/v1/me/notifications?per_page=2&page=2', bearer($this->citizen))->assertOk()->assertMatchesContract();

    expect($page->json('data'))->toHaveCount(1)->and($page->json('meta'))->toMatchArray(['page' => 2, 'per_page' => 2, 'total' => 3]);
    $this->getJson('/api/v1/me/notifications?per_page=101', bearer($this->citizen))->assertStatus(400);
})->group('FR-011');

it('FR-011 marks one of my notifications read, idempotently', function () {
    $id = s6Notification($this->citizen);

    $this->postJson("/api/v1/me/notifications/{$id}/read", [], bearer($this->citizen))->assertNoContent();
    $this->postJson("/api/v1/me/notifications/{$id}/read", [], bearer($this->citizen))->assertNoContent();

    expect(DB::table('notifications')->where('id', $id)->value('is_read'))->toBeTrue();
})->group('FR-011');

it('FR-011 another user\'s notification or a malformed id is 404', function () {
    $foreign = s6Notification($this->other);

    $this->postJson("/api/v1/me/notifications/{$foreign}/read", [], bearer($this->citizen))->assertNotFound()->assertMatchesContract();
    $this->postJson('/api/v1/me/notifications/not-a-uuid/read', [], bearer($this->citizen))->assertNotFound();

    expect(DB::table('notifications')->where('id', $foreign)->value('is_read'))->toBeFalse();
})->group('FR-011', 'NFR-013');

it('FR-011 marks all my notifications read and leaves others untouched', function () {
    s6Notification($this->citizen);
    s6Notification($this->citizen);
    $foreign = s6Notification($this->other);

    $this->postJson('/api/v1/me/notifications/read-all', [], bearer($this->citizen))->assertNoContent();
    $this->postJson('/api/v1/me/notifications/read-all', [], bearer($this->citizen))->assertNoContent();

    expect(DB::table('notifications')->where('user_id', $this->citizen->id)->where('is_read', false)->count())->toBe(0)
        ->and(DB::table('notifications')->where('id', $foreign)->value('is_read'))->toBeFalse();
})->group('FR-011');

it('FR-011 every role reads its own notification centre; no token is 401', function (string $role) {
    $user = userWithRole($role);
    s6Notification($user);

    $this->getJson('/api/v1/me/notifications', bearer($user))->assertOk()->assertJsonPath('meta.unread_count', 1);
})->with([Role::CITIZEN, Role::DISPATCHER, Role::FIELD_UNIT_REPRESENTATIVE, Role::SYSTEM_ADMINISTRATOR])->group('FR-011', 'NFR-007');

it('FR-011 an anonymous request is 401', function () {
    $this->getJson('/api/v1/me/notifications')->assertUnauthorized()->assertMatchesContract();
})->group('FR-011', 'NFR-007');

it('FR-011 the purge removes read notifications older than 90 days and keeps the rest', function () {
    Carbon::setTestNow('2026-12-10 12:00:00');
    $oldRead = s6Notification($this->citizen, ['is_read' => true, 'created_at' => now()->subDays(91)]);
    $oldUnread = s6Notification($this->citizen, ['created_at' => now()->subDays(200)]);
    $recentRead = s6Notification($this->citizen, ['is_read' => true, 'created_at' => now()->subDays(89)]);

    Artisan::call('notifications:purge-read');

    expect(DB::table('notifications')->pluck('id')->all())->toEqualCanonicalizing([$oldUnread, $recentRead])
        ->and(DB::table('notifications')->where('id', $oldRead)->exists())->toBeFalse();
})->group('FR-011');

it('FR-011 S6-D9 system notification text follows Accept-Language; dispatcher text stays as written', function () {
    s6Notification($this->citizen, [
        'type' => 'status_update', 'created_at' => now()->subMinute(),
        'title' => trans('notifications.status_update.under_review.title', [], 'ar'),
        'body' => trans('notifications.status_update.under_review.body', [], 'ar'),
    ]);
    s6Notification($this->citizen, ['type' => 'closure', 'title' => trans('notifications.closure.title', [], 'ar'), 'body' => 'مكرر']);

    $en = $this->getJson('/api/v1/me/notifications', bearer($this->citizen) + ['Accept-Language' => 'en'])->assertOk()->assertMatchesContract();
    expect($en->json('data.0'))->toMatchArray(['title' => 'Your report was closed', 'body' => 'مكرر'])
        ->and($en->json('data.1'))->toMatchArray(['title' => 'Your report is under review', 'body' => 'The operations room has started reviewing your report.']);

    $ar = $this->getJson('/api/v1/me/notifications', bearer($this->citizen) + ['Accept-Language' => 'ar'])->assertOk();
    expect($ar->json('data.0.title'))->toBe('تم إغلاق بلاغك')
        ->and($ar->json('data.1.body'))->toBe('بدأت غرفة العمليات مراجعة بلاغك.');
})->group('FR-011', 'NFR-022');

it('FR-011 an unknown stored text is returned unchanged in every language', function () {
    s6Notification($this->citizen, ['title' => 'نص مخزّن قديم', 'body' => 'نص']);

    $this->getJson('/api/v1/me/notifications', bearer($this->citizen) + ['Accept-Language' => 'en'])
        ->assertOk()->assertJsonPath('data.0.title', 'نص مخزّن قديم')->assertJsonPath('data.0.body', 'نص');
})->group('FR-011');
