<?php

use App\Modules\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Support\ChatFixture;

uses(RefreshDatabase::class);

it('FR-025 scopes history before paging, handles gaps, ties and filtered totals', function () {
    $f = new ChatFixture;
    $path = $f->path();
    $headers = bearer($f->citizen);
    $this->getJson($path, $headers)->assertOk()->assertMatchesContract()->assertExactJson(['data' => [], 'meta' => ['page' => 1, 'per_page' => 25, 'total' => 0]]);
    $other = $f->report();
    $ids = [];
    $time = now();
    foreach (range(1, 102) as $i) {
        $id = DB::table('chat_messages')->insertGetId(['report_id' => $i === 2 ? $other : $f->id, 'sender_id' => $f->citizen->id, 'sent_at' => $time, 'message' => 'Msg '.$i]);
        if ($i !== 2) {
            $ids[] = $id;
        }
    }
    foreach ([[0, 1, 100], [0, 2, 100], [0, 1, 25], [$ids[0], 2, 25], [$ids[75], 1, 25], [$ids[99], 1, 25], [$ids[100], 2, 25]] as [$cursor,$page,$size]) {
        $expected = array_values(array_filter($ids, fn ($id) => $id > $cursor));
        $result = $this->getJson($path."?after_id=$cursor&page=$page&per_page=$size", $headers)->assertOk()->assertMatchesContract()->assertJsonPath('meta.total', count($expected));
        expect(array_column($result->json('data'), 'id'))->toBe(array_slice($expected, ($page - 1) * $size, $size));
    }
    foreach (['page=0', 'per_page=101', 'after_id=a', 'after_id=9223372036854775808', 'page=1&page=2', 'other=1', 'page=9223372036854775807'] as $bad) {
        $this->getJson($path.'?'.$bad, $headers)->assertBadRequest()->assertMatchesContract()->assertJsonPath('code', 'malformed_request');
    }
})->group('FR-025');

it('FR-025 rejects unauthorized lists and sends without disclosing another report', function () {
    $f = new ChatFixture;
    foreach (['get', 'post'] as $verb) {
        $call = fn ($path, $who = null) => $this->json($verb, $path, $verb === 'post' ? ['message' => 'Hi'] : [], $who ? bearer($who) : []);
        $call($f->path())->assertUnauthorized()->assertMatchesContract();
        $call($f->path(), userWithRole(Role::CITIZEN))->assertNotFound()->assertMatchesContract();
        $call($f->path('me', 'invalid'), $f->citizen)->assertNotFound()->assertMatchesContract();
        $call($f->path(), $f->dispatcher)->assertForbidden()->assertMatchesContract();
        foreach ([$f->citizen, userWithRole(Role::FIELD_UNIT_REPRESENTATIVE), userWithRole(Role::SYSTEM_ADMINISTRATOR)] as $wrong) {
            $call($f->path('operations'), $wrong)->assertForbidden()->assertMatchesContract();
        }
    }
    $f->revoke();
    $this->getJson($f->path('operations'), bearer($f->dispatcher))->assertForbidden()->assertMatchesContract();
    $this->postJson($f->path('operations'), ['message' => 'Access denied'], bearer($f->dispatcher))->assertForbidden()->assertMatchesContract();
    expect(DB::table('chat_messages')->count())->toBe(0);
})->group('FR-025', 'NFR-007');

it('NFR-011 limits authenticated reads on both chat surfaces', function () {
    config(['rate-limits.authenticated.per_minute' => 1]);
    $f = new ChatFixture;
    foreach (['me' => $f->citizen, 'operations' => $f->dispatcher] as $audience => $user) {
        $headers = bearer($user);
        $this->getJson($f->path($audience), $headers)->assertOk();
        $this->getJson($f->path($audience), $headers)->assertTooManyRequests()->assertMatchesContract()->assertHeader('Retry-After');
    }
})->group('NFR-011', 'FR-025');
