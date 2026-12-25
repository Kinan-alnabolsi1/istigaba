<?php

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\ChatFixture;

uses(RefreshDatabase::class);

it('FR-025 projects only the authorized sender fields in history and send results', function (bool $anonymous, string $source) {
    $f = new ChatFixture;
    $id = $f->report($anonymous, $source);
    $mine = $f->path('me', $id);
    $ops = $f->path('operations', $id);
    $post = $this->postJson($mine, ['message' => 'Hello'], bearer($f->citizen))->assertCreated()->assertMatchesContract()->json();
    $reply = $this->postJson($ops, ['message' => 'Reply'], bearer($f->dispatcher))->assertCreated()->assertMatchesContract()->json();
    $citizen = $this->getJson($mine, bearer($f->citizen))->assertOk()->assertMatchesContract()->json('data');
    $desk = $this->getJson($ops, bearer($f->dispatcher))->assertOk()->assertMatchesContract()->json('data');
    expect($post)->toBe($citizen[0])->and($reply)->toBe($desk[1])
        ->and($desk[0]['sender'])->toEqual(['role' => 'citizen', 'display_name' => $anonymous ? 'Anonymous Reporter' : 'Citizen Canary'])
        ->and($desk[1]['sender'])->toEqual(['role' => 'dispatcher', 'display_name' => 'Dispatcher Canary'])
        ->and(array_column($citizen, 'sender_role'))->toBe(['citizen', 'operations_room'])
        ->and(array_column($citizen, 'is_mine'))->toBe([true, false]);
    foreach ($citizen as $row) {
        expect(array_keys($row))->toEqualCanonicalizing(['id', 'report_id', 'message', 'sent_at', 'sender_role', 'is_mine']);
    }
    foreach ($desk as $row) {
        expect(array_keys($row))->toEqualCanonicalizing(['id', 'report_id', 'message', 'sent_at', 'sender']);
    }
    expect(json_encode($citizen))->not->toContain('Canary');
    if ($anonymous) {
        expect(json_encode($desk))->not->toContain('Citizen Canary');
    }
})->with([[true, 'manual'], [true, 'ai_bot'], [false, 'sos']])->group('FR-025', 'FR-009', 'NFR-013');
