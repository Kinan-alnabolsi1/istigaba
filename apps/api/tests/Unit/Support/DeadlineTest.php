<?php

use App\Support\RequestId\RequestIdMiddleware;
use App\Support\Time\Deadline;
use App\Support\Time\MonotonicClock;
use App\Support\Time\RequestStart;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Tests\Support\FakeMonotonicClock;

it('NFR-003 a deadline counts down on the monotonic clock only', function () {
    $clock = new FakeMonotonicClock(5_000_000_000);
    $deadline = new Deadline(5_000_000_000 + 15_000_000_000, $clock);

    expect($deadline->remainingNs())->toBe(15_000_000_000)
        ->and($deadline->remainingMs())->toBe(15_000)
        ->and($deadline->remainingSeconds())->toBe(15.0);

    $clock->advanceMs(14_250.5);
    expect($deadline->remainingMs())->toBe(749)
        ->and($deadline->remainingSeconds())->toEqualWithDelta(0.7495, 0.0001);

    $clock->advanceMs(1_000);
    expect($deadline->remainingNs())->toBeLessThan(0)
        ->and($deadline->remainingMs())->toBeLessThan(0);
})->group('NFR-003');

it('NFR-003 the request deadline falls back to istigaba.started_at when ISTIGABA_START_NS is not defined', function () {
    // The constant is only defined by public/index.php; tests never define it.
    expect(defined('ISTIGABA_START_NS'))->toBeFalse();

    $clock = new FakeMonotonicClock(90_000_000_000);
    app()->instance(MonotonicClock::class, $clock);
    $request = Request::create('/api/v1/me/ai-drafts/text', 'POST');
    $request->attributes->set('istigaba.started_at', 88_000_000_000);

    $deadline = Deadline::forRequest($request, 15);

    // Started 2 s ago (by the request's own hrtime mark), so 13 s remain.
    expect($deadline->remainingMs())->toBe(13_000);
})->group('NFR-003');

it('NFR-003 the request start never reads wall-clock values', function () {
    $clock = new FakeMonotonicClock(42_000_000_000);
    app()->instance(MonotonicClock::class, $clock);
    $request = Request::create('/x', 'GET', server: ['REQUEST_TIME_FLOAT' => 1.0]);

    // No hrtime mark at all: the start is "now" on the monotonic clock, not REQUEST_TIME_FLOAT or LARAVEL_START.
    expect(RequestStart::ns($request))->toBe(42_000_000_000);

    $source = (string) file_get_contents(app_path('Support/Time/RequestStart.php'))
        .file_get_contents(app_path('Support/Time/Deadline.php'));
    expect($source)->not->toContain('REQUEST_TIME_FLOAT')
        ->not->toContain('LARAVEL_START')
        ->not->toContain('microtime(');
})->group('NFR-003');

it('NFR-003 T-START is the first statement of public/index.php and uses hrtime', function () {
    $lines = file(public_path('index.php'), FILE_IGNORE_NEW_LINES) ?: [];
    $statements = array_values(array_filter(
        array_map('trim', $lines),
        fn (string $line) => $line !== '' && ! str_starts_with($line, '<?php') && ! str_starts_with($line, '//')
            && ! str_starts_with($line, '/*') && ! str_starts_with($line, '*') && ! str_starts_with($line, 'use '),
    ));

    expect($statements[0] ?? null)->toBe("define('ISTIGABA_START_NS', hrtime(true));");
})->group('NFR-003');

it('NFR-003 bootstrap_ms is computed from ISTIGABA_START_NS and the first middleware mark', function () {
    expect(RequestStart::bootstrapMs(1_000_000_000, 1_012_500_000))->toBe(12.5)
        ->and(RequestStart::bootstrapMs(null, 1_012_500_000))->toBeNull();
})->group('NFR-003');

it('NFR-003 the access log line carries bootstrap_ms (null when the request did not start in public/index.php)', function () {
    Log::spy();
    $request = Request::create('/health', 'GET');
    $middleware = new RequestIdMiddleware;
    $response = $middleware->handle($request, fn () => response()->json(['status' => 'ok']));
    $middleware->terminate($request, $response);

    Log::shouldHaveReceived('info')->withArgs(
        fn (string $event, array $context) => $event === 'http.request'
            && array_key_exists('bootstrap_ms', $context) && $context['bootstrap_ms'] === null
            && is_float($context['duration_ms']),
    )->once();
})->group('NFR-003');
