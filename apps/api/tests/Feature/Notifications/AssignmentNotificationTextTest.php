<?php

use App\Modules\Identity\Models\Role;
use App\Modules\Notifications\Enums\NotificationText;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    $this->dispatcher = userWithRole(Role::DISPATCHER);
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->type = insertReportType();
    $this->unit = newFieldUnit();
    $this->rep = representativeOf($this->unit);
});

it('FR-011 NFR-022 every S7 system text exists in Arabic and English', function () {
    foreach (NotificationText::cases() as $text) {
        expect($text->title('ar'))->not->toBe($text->title('en'))
            ->and($text->title('en'))->not->toStartWith('notifications.');
    }
})->group('FR-011', 'NFR-022');

it('FR-011 S7-D7 the two cancelled-mission texts share a title and are told apart by their body on read', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'en_route']);
    insertAssignment($id, $this->unit, $this->dispatcher, 'en_route');
    $this->postJson("/api/v1/operations/reports/{$id}/assignments/active/reassign", ['field_unit_id' => newFieldUnit('Other')], bearer($this->dispatcher))->assertCreated();
    $second = insertReport($this->citizen, $this->type, ['current_status' => 'on_site']);
    insertAssignment($second, $this->unit, $this->dispatcher, 'on_site');
    $this->postJson("/api/v1/operations/reports/{$second}/close", ['close_reason' => 'Duplicate'], bearer($this->dispatcher))->assertOk();

    $en = $this->getJson('/api/v1/me/notifications', bearer($this->rep) + ['Accept-Language' => 'en'])->assertOk()->assertMatchesContract();
    $bodies = array_column($en->json('data'), 'body', 'report_id');
    expect($bodies[$id])->toBe(NotificationText::UnitMissionReassigned->body('en'))
        ->and($bodies[$second])->toBe(NotificationText::UnitMissionClosed->body('en'))
        ->and(array_unique(array_column($en->json('data'), 'title')))->toBe([NotificationText::UnitMissionClosed->title('en')]);

    $ar = $this->getJson('/api/v1/me/notifications', bearer($this->rep) + ['Accept-Language' => 'ar'])->assertOk();
    expect(array_column($ar->json('data'), 'body', 'report_id')[$id])->toBe(NotificationText::UnitMissionReassigned->body('ar'));
})->group('FR-011', 'NFR-022', 'D-22b');

it('FR-038 the reporter reads the mission texts in the request language', function () {
    $id = insertReport($this->citizen, $this->type, ['current_status' => 'assigned']);
    $a = insertAssignment($id, $this->unit, $this->dispatcher, 'assigned');
    $this->postJson("/api/v1/field/assignments/{$a}/en-route", [], bearer($this->rep))->assertOk();

    $this->getJson('/api/v1/me/notifications', bearer($this->citizen) + ['Accept-Language' => 'en'])->assertOk()
        ->assertJsonPath('data.0.title', 'The field unit is on its way')->assertJsonPath('data.0.type', 'status_update');
})->group('FR-038', 'FR-011', 'NFR-022');
