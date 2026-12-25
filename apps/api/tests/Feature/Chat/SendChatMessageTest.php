<?php

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Support\ChatFixture;

uses(RefreshDatabase::class);

it('FR-025 accepts only a trimmed Unicode string and preserves identical deliberate sends', function () {
    $f = new ChatFixture;
    $headers = bearer($f->citizen);
    $path = $f->path();
    $this->postJson($path, ['message' => 'test', 'sender_id' => $f->dispatcher->id], $headers)->assertUnprocessable()->assertMatchesContract();
    $this->postJson($path, ['bad'], $headers)->assertBadRequest()->assertMatchesContract();
    foreach ([null, 1, [], false, '', "\u{00a0} \t\n\u{feff}", "a\0b", str_repeat('ش', 4001), str_repeat('🔥', 4001)] as $text) {
        $this->postJson($path, ['message' => $text], $headers)->assertUnprocessable()->assertMatchesContract()->assertJsonValidationErrors('message');
    }
    $valid = str_repeat('س🔥', 2000);
    foreach (['س', "نص\n  آخر", $valid, $valid] as $text) {
        $this->postJson($path, ['message' => "\u{00a0} ".$text." \n"], $headers)->assertCreated()->assertMatchesContract()->assertJsonPath('message', $text)->assertJsonPath('is_mine', true);
    }
    expect(DB::table('chat_messages')->count())->toBe(4);
})->group('FR-025');

it('FR-025 closed reports retain history without new messages or side effects', function () {
    $f = new ChatFixture;
    $this->postJson($f->path(), ['message' => 'First'], bearer($f->citizen))->assertCreated()->assertMatchesContract();
    DB::table('reports')->where('id', $f->id)->update(['current_status' => 'closed']);
    foreach (['me' => $f->citizen, 'operations' => $f->dispatcher] as $audience => $user) {
        $this->postJson($f->path($audience), ['message' => 'late'], bearer($user))->assertConflict()->assertJsonPath('code', 'report_closed')->assertMatchesContract();
        $this->getJson($f->path($audience), bearer($user))->assertOk()->assertJsonCount(1, 'data')->assertMatchesContract();
    }
    expect(DB::table('notifications')->count())->toBe(0)->and(DB::table('report_timeline')->count())->toBe(0);
})->group('FR-025', 'FR-028');

it('NFR-011 charges attempts by sender and canonical report id independently of reads', function () {
    $f = new ChatFixture;
    $headers = bearer($f->citizen);
    $send = fn ($path, $user) => $this->postJson($path, ['message' => 'Test'], $user);
    $this->postJson($f->path(), ['message' => ' '], $headers)->assertUnprocessable()->assertMatchesContract();
    foreach (range(2, 30) as $i) {
        $send($f->path(), $headers)->assertCreated()->assertMatchesContract();
    }
    $send($f->path('me', strtoupper($f->id)), $headers)->assertTooManyRequests()->assertMatchesContract()->assertHeader('Retry-After')->assertJsonPath('code', 'rate_limited');
    $this->getJson($f->path(), $headers)->assertOk()->assertMatchesContract();
    $send($f->path('operations'), bearer($f->dispatcher))->assertCreated()->assertMatchesContract();
    $send($f->path('me', $f->report()), $headers)->assertCreated()->assertMatchesContract();
    $this->travel(61)->seconds();
    $send($f->path(), $headers)->assertCreated()->assertMatchesContract();
})->group('NFR-011', 'FR-025');
