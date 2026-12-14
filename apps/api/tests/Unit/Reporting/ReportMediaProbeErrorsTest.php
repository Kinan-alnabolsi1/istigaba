<?php

use App\Modules\Reporting\Exceptions\InvalidReportMedia;
use App\Modules\Reporting\Exceptions\ReportMediaProbeTimedOut;
use App\Modules\Reporting\Exceptions\ReportMediaProbeUnavailable;
use App\Modules\Reporting\Services\Media\ReportMediaProbe;
use Illuminate\Process\Exceptions\ProcessTimedOutException;
use Illuminate\Process\FakeProcessResult;
use Illuminate\Process\PendingProcess;
use Illuminate\Support\Facades\Process;
use Symfony\Component\Process\Exception\ProcessTimedOutException as SymfonyProcessTimedOutException;
use Symfony\Component\Process\Process as SymfonyProcess;

/*
| S8 VAL-1 (approved V-a): the probe's timeout and start failure get their own types so the AI path can
| answer 503 + fallback instead of calling a possibly valid file invalid. Both extend InvalidReportMedia,
| so the manual-report and field-attachment callers keep their 422 unchanged. The timeout is optional and
| defaults to the existing 8 s.
*/

function s8ProbeLeftovers(): array
{
    return glob(rtrim(sys_get_temp_dir(), '/\\').DIRECTORY_SEPARATOR.'istigaba-media-*') ?: [];
}

it('FR-014 VAL-1 a probe stopped by its timeout raises ReportMediaProbeTimedOut, still an InvalidReportMedia', function () {
    $before = s8ProbeLeftovers();
    Process::fake(fn () => throw new ProcessTimedOutException(
        new SymfonyProcessTimedOutException(new SymfonyProcess(['ffprobe']), SymfonyProcessTimedOutException::TYPE_GENERAL),
        new FakeProcessResult,
    ));

    $e = null;
    try {
        (new ReportMediaProbe)->inspect('RIFFbytes', 'wav', false);
    } catch (Throwable $caught) {
        $e = $caught;
    }

    expect($e)->toBeInstanceOf(ReportMediaProbeTimedOut::class)
        ->and($e)->toBeInstanceOf(InvalidReportMedia::class)
        ->and(s8ProbeLeftovers())->toBe($before);
})->group('FR-014');

it('FR-014 VAL-1 an ffprobe that cannot start raises ReportMediaProbeUnavailable, still an InvalidReportMedia', function () {
    $before = s8ProbeLeftovers();
    config(['report-media.ffprobe' => base_path('tests/Support/no-such-ffprobe-'.bin2hex(random_bytes(4)))]);

    $e = null;
    try {
        (new ReportMediaProbe)->inspect('RIFFbytes', 'wav', false);
    } catch (Throwable $caught) {
        $e = $caught;
    }

    expect($e)->toBeInstanceOf(ReportMediaProbeUnavailable::class)
        ->and($e)->toBeInstanceOf(InvalidReportMedia::class)
        ->and(s8ProbeLeftovers())->toBe($before);
})->group('FR-014');

it('FR-014 VAL-1 a shell "cannot run" exit code is a start failure, other failures stay plain InvalidReportMedia', function (int $exitCode, string $class) {
    // An executable that exists, so only the exit code decides.
    config(['report-media.ffprobe' => PHP_BINARY]);
    Process::fake(['*' => Process::result(output: '', errorOutput: 'x', exitCode: $exitCode)]);

    $e = null;
    try {
        (new ReportMediaProbe)->inspect('RIFFbytes', 'wav', false);
    } catch (Throwable $caught) {
        $e = $caught;
    }

    expect($e::class)->toBe($class);
})->with([
    'not found' => [127, ReportMediaProbeUnavailable::class],
    'not executable' => [126, ReportMediaProbeUnavailable::class],
    'windows not found' => [9009, ReportMediaProbeUnavailable::class],
    'decode error' => [1, InvalidReportMedia::class],
])->group('FR-014');

it('FR-014 VAL-1 the probe timeout is optional and defaults to 8 seconds', function (?int $timeout, int $expected) {
    Process::fake(['*' => Process::result(output: '{"streams":[{"codec_type":"audio"}],"frames":[]}')]);

    (new ReportMediaProbe)->inspect('RIFFbytes', 'wav', false, $timeout);

    Process::assertRan(fn (PendingProcess $process): bool => $process->timeout === $expected);
})->with([
    'default' => [null, 8],
    'AI path V-a' => [3, 3],
])->group('FR-014');

it('FR-014 VAL-1 a timeout below one second is refused before any process starts', function () {
    Process::fake();

    expect(fn () => (new ReportMediaProbe)->inspect('RIFFbytes', 'wav', false, 0))->toThrow(InvalidArgumentException::class);
    Process::assertNothingRan();
})->group('FR-014');
