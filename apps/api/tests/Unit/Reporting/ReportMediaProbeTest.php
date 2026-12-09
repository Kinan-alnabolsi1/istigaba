<?php

use App\Modules\Reporting\Exceptions\InvalidReportMedia;
use App\Modules\Reporting\Services\Media\ReportMediaProbe;
use Illuminate\Process\PendingProcess;
use Illuminate\Support\Facades\Process;

function reportProbeStagingDirs(): array
{
    return glob(rtrim(sys_get_temp_dir(), '/\\').DIRECTORY_SEPARATOR.'istigaba-media-*') ?: [];
}

it('FR-007 runs FFprobe on a staged local file only and removes the staging directory', function () {
    config(['report-media.ffprobe' => 'ffprobe-test']);
    $before = reportProbeStagingDirs();
    Process::fake(['*' => Process::result(output: '{"streams":[{"codec_type":"audio"}],"frames":[]}')]);

    $result = (new ReportMediaProbe)->inspect('RIFFbytes', 'wav', false);

    expect($result['streams'][0]['codec_type'])->toBe('audio')
        ->and(reportProbeStagingDirs())->toEqual($before);
    Process::assertRan(function (PendingProcess $process): bool {
        $command = $process->command;

        return is_array($command) && $command[0] === 'ffprobe-test'
            && in_array('-protocol_whitelist', $command, true) && $command[array_search('-protocol_whitelist', $command, true) + 1] === 'file'
            && $command[array_search('-f', $command, true) + 1] === 'wav'
            && $process->timeout === 8;
    });
})->group('FR-007', 'NFR-013', 'NFR-017');

it('FR-007 rejects media when FFprobe fails, writes diagnostics or returns invalid JSON', function (array $result) {
    $before = reportProbeStagingDirs();
    Process::fake(['*' => Process::result(...$result)]);

    expect(fn () => (new ReportMediaProbe)->inspect('bytes', 'mov', true))->toThrow(InvalidReportMedia::class)
        ->and(reportProbeStagingDirs())->toEqual($before);
})->with([
    'non-zero exit' => [['output' => '{}', 'exitCode' => 1]],
    'diagnostics' => [['output' => '{}', 'errorOutput' => 'moov atom not found']],
    'not JSON' => [['output' => 'garbage']],
])->group('FR-007', 'NFR-013', 'NFR-017');

it('FR-007 refuses demuxers outside the approved list before starting a process', function () {
    Process::fake();

    expect(fn () => (new ReportMediaProbe)->inspect('bytes', 'concat', false))->toThrow(RuntimeException::class);
    Process::assertNothingRan();
})->group('FR-007', 'NFR-013');
