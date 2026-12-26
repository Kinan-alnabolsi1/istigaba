<?php

use App\Modules\Identity\Models\Role;
use Database\Factories\UserFactory;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

it('NFR-017 prunes expired or revoked tokens only after 30 full days across batches', function () {
    seedIdentity();
    $this->freezeSecond();
    $id = userWithRole(Role::CITIZEN)->id;
    $cutoff = now()->subDays(30);
    $rows = [];
    foreach (range(1, 505) as $i) {
        $rows[] = ['user_id' => $id, 'token_hash' => hash('sha256', (string) $i),
            'expires_at' => $cutoff->copy()->subSecond(), 'revoked_at' => null];
    }
    DB::table('refresh_tokens')->insert($rows);
    foreach ([
        'revoked' => [now()->subDay(), $cutoff->copy()->subSecond()],
        'active' => [now()->addDay(), null],
        'expired-boundary' => [$cutoff, null],
        'revoked-boundary' => [now()->subDay(), $cutoff],
        'recent' => [now()->addDay(), now()->subDay()],
    ] as $label => [$expires, $revoked]) {
        DB::table('refresh_tokens')->insert(['user_id' => $id, 'token_hash' => $label,
            'expires_at' => $expires, 'revoked_at' => $revoked]);
    }
    $this->artisan('refresh-tokens:purge')->expectsOutput('Purged 506 refresh tokens.')->assertSuccessful();
    $this->artisan('refresh-tokens:purge')->expectsOutput('Purged 0 refresh tokens.')->assertSuccessful();
    expect(DB::table('refresh_tokens')->orderBy('token_hash')->pluck('token_hash')->all())
        ->toBe(['active', 'expired-boundary', 'recent', 'revoked-boundary']);
})->group('NFR-017');

it('NFR-006 NFR-017 retains rotation evidence for reuse detection', function () {
    seedIdentity();
    $user = userWithRole(Role::CITIZEN);
    $first = $this->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => UserFactory::PASSWORD])->assertOk()->json();
    $body = ['refresh_token' => $first['refresh_token']];
    $this->postJson('/api/v1/auth/refresh', $body)->assertOk();
    $this->artisan('refresh-tokens:purge')->assertSuccessful();
    $this->postJson('/api/v1/auth/refresh', $body)->assertUnauthorized();
    expect(DB::table('refresh_tokens')->where('user_id', $user->id)->whereNull('revoked_at')->count())->toBe(0);
})->group('NFR-006', 'NFR-017');

it('NFR-017 schedules non-overlapping retention jobs', function (string $name, string $expression) {
    $event = collect(app(Schedule::class)->events())->first(fn ($e) => str_contains((string) $e->command, $name));
    expect($event)->not->toBeNull()->and($event->expression)->toBe($expression)->and($event->withoutOverlapping)->toBeTrue();
})->with([['refresh-tokens:purge', '5 3 * * *'], ['uploads:purge-staging', '*/15 * * * *']])->group('NFR-017');
