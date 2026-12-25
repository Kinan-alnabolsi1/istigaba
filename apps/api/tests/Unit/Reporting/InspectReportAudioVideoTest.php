<?php

use App\Modules\Reporting\Exceptions\InvalidReportMedia;
use App\Modules\Reporting\Services\Media\InspectReportAudioVideo;
use App\Modules\Reporting\Services\Media\ReportMediaProbe;
use Illuminate\Http\UploadedFile;

function reportPcm(int $samples): string
{
    $pcm = str_repeat("\0", $samples * 2);
    $body = 'WAVEfmt '.pack('VvvVVvv', 16, 1, 1, 8000, 16000, 2, 16).'data'.pack('V', strlen($pcm)).$pcm;

    return 'RIFF'.pack('V', strlen($body)).$body;
}

function reportBox(string $name, string $body): string
{
    return pack('N', strlen($body) + 8).$name.$body;
}

function reportIsoMedia(string $kind, ?string $edits = null): string
{
    $track = reportBox('mdia', reportBox('hdlr', str_repeat("\0", 8).$kind.str_repeat("\0", 12)));
    if ($edits !== null) {
        $track .= reportBox('edts', reportBox('elst', $edits));
    }

    return reportBox('ftyp', 'isom'.pack('N', 0).'mp42').reportBox('moov', reportBox('trak', $track)).reportBox('mdat', 'frames');
}

function reportMp3WithXing(): string
{
    $header = "\xff\xfb\x90\x64";
    // MPEG-1 Layer III stereo, 44.1 kHz, 128 kb/s. The Xing count excludes its header frame.
    $info = $header.str_repeat("\0", 32).'Xing'.pack('NNN', 3, 2, 1251);

    return str_pad($info, 417, "\0").str_repeat(str_pad($header, 417, "\0"), 2);
}

function reportAudioFrames(int $samples, int $rate = 8000, ?int $ticks = null): array
{
    return ['streams' => [['codec_type' => 'audio', 'sample_rate' => (string) $rate, 'duration_ts' => $ticks ?? $samples, 'time_base' => "1/$rate"]],
        'frames' => [['nb_samples' => $samples]]];
}

it('FR-007 applies the exact 60 second audio boundary from PCM and decoded samples', function (int $samples, bool $accepted) {
    $wav = reportPcm($samples);
    $probe = Mockery::mock(ReportMediaProbe::class);
    $probe->shouldReceive('inspect')->once()->with($wav, 'wav', false)->andReturn(reportAudioFrames($samples));
    $run = fn () => (new InspectReportAudioVideo($probe))->inspect(UploadedFile::fake()->createWithContent('voice.png', $wav)->mimeType('image/png'));

    if ($accepted) {
        $result = $run();
        expect($result->mimeType)->toBe('audio/wav')->and($result->audioSamples)->toBe($samples)->and($result->sampleRate)->toBe(8000);
    } else {
        expect($run)->toThrow(InvalidReportMedia::class);
    }
})->with([[479992, true], [480000, true], [480008, false]])->group('FR-007', 'NFR-019');

it('FR-007 rejects broken audio and video framing before an external process starts', function (string $case) {
    $raw = match ($case) {
        'short wave' => substr(reportPcm(200), 0, -1),
        'misaligned wave' => substr_replace(substr(reportPcm(200), 0, -1), pack('V', 399), 40, 4)."\0",
        'truncated MP3' => substr(reportMp3WithXing(), 0, -3),
        'missing MP3 frame' => substr(reportMp3WithXing(), 0, -417),
        'truncated video' => substr(reportIsoMedia('vide'), 0, -4),
        'invalid edit list' => reportIsoMedia('soun', "\xff\0\0\0".pack('N', 1).str_repeat("\0", 12)),
        'spoofed' => 'this is not a video',
    };
    $probe = Mockery::mock(ReportMediaProbe::class);
    $probe->shouldNotReceive('inspect');

    expect(fn () => (new InspectReportAudioVideo($probe))->inspect(UploadedFile::fake()->createWithContent('file.mp4', $raw)))
        ->toThrow(InvalidReportMedia::class);
})->with(['short wave', 'misaligned wave', 'truncated MP3', 'missing MP3 frame', 'truncated video', 'invalid edit list', 'spoofed'])
    ->group('FR-007', 'NFR-013');

it('FR-007 classifies MP4 by track content and requires successful decoded video frames', function () {
    $raw = reportIsoMedia('vide');
    $probe = Mockery::mock(ReportMediaProbe::class);
    $probe->shouldReceive('inspect')->once()->with($raw, 'mov', true)->andReturn(['streams' => [
        ['codec_type' => 'video', 'nb_read_frames' => '3', 'disposition' => ['attached_pic' => 0]],
    ]]);

    $verified = (new InspectReportAudioVideo($probe))->inspect(UploadedFile::fake()->createWithContent('audio.m4a', $raw)->mimeType('audio/mp4'));
    expect($verified->mimeType)->toBe('video/mp4')->and($verified->sizeBytes)->toBe(strlen($raw))->and($verified->audioSamples)->toBeNull();
})->group('FR-007', 'NFR-013');

it('FR-014 accepts only sub-frame AAC timing differences within both exact duration limits', function (
    int $samples, int $ticks, bool $accepted, string $codec = 'aac', string $timeBase = '1/44100',
) {
    $raw = reportIsoMedia('soun');
    $decoded = reportAudioFrames($samples, 44100, $ticks);
    $decoded['streams'][0]['codec_name'] = $codec;
    $decoded['streams'][0]['time_base'] = $timeBase;
    $decoded['frames'] = array_fill(0, intdiv($samples - 1, 1024), ['nb_samples' => 1024]);
    $decoded['frames'][] = ['nb_samples' => ($samples - 1) % 1024 + 1];
    $probe = Mockery::mock(ReportMediaProbe::class);
    $probe->shouldReceive('inspect')->once()->with($raw, 'mov', false)->andReturn($decoded);
    $inspect = fn () => (new InspectReportAudioVideo($probe))->inspect(UploadedFile::fake()->createWithContent('voice.m4a', $raw));

    if ($accepted) {
        expect($inspect()->audioSamples)->toBe($samples);
    } else {
        expect($inspect)->toThrow(InvalidReportMedia::class);
    }
})->with([
    'Android short note' => [36863, 36862, true],
    'Android longer note' => [1287168, 1287115, true],
    'exact minute of decoded samples' => [2646000, 2645999, true],
    'one decoded sample over' => [2646001, 2646000, false],
    'one declared sample over' => [2646000, 2646001, false],
    'a complete frame missing' => [36864, 35840, false],
    'beyond the final partial frame' => [35842, 35839, false],
    'declared longer than decoded' => [36864, 36865, false],
    'different codec' => [36863, 36862, false, 'alac'],
    'different time base' => [36863, 36862, false, 'aac', '1/48000'],
])->group('FR-014', 'FR-007', 'NFR-019');

it('FR-007 rejects discrepancies between the audio edit duration and decoded samples', function () {
    $raw = reportIsoMedia('soun');
    $probe = Mockery::mock(ReportMediaProbe::class);
    $probe->shouldReceive('inspect')->once()->with($raw, 'mov', false)->andReturn(reportAudioFrames(8000, ticks: 7999));

    expect(fn () => (new InspectReportAudioVideo($probe))->inspect(UploadedFile::fake()->createWithContent('clip.m4a', $raw)))
        ->toThrow(InvalidReportMedia::class);
})->group('FR-007', 'NFR-019');

it('FR-007 verifies the decoded MP3 sample count against the LAME padding and complete frame count', function (int $decoded, bool $accepted) {
    $encodedDelayAndPadding = (20 << 12) | 44;
    $tag = 'LAME3.100'.str_repeat("\0", 12).substr(pack('N', $encodedDelayAndPadding), 1);
    $raw = substr_replace(reportMp3WithXing(), $tag, 52, strlen($tag));
    $probe = Mockery::mock(ReportMediaProbe::class);
    $probe->shouldReceive('inspect')->once()->with($raw, 'mp3', false)->andReturn(reportAudioFrames($decoded, 44100));
    $inspect = fn () => (new InspectReportAudioVideo($probe))->inspect(UploadedFile::fake()->createWithContent('audio.mp3', $raw));

    if ($accepted) {
        expect($inspect()->audioSamples)->toBe(2240);
    } else {
        expect($inspect)->toThrow(InvalidReportMedia::class);
    }
})->with([[2240, true], [2239, false]])->group('FR-007', 'NFR-019');

it('FR-007 rejects oversized audio and video uploads before invoking the decoder', function () {
    $probe = Mockery::mock(ReportMediaProbe::class);
    $probe->shouldNotReceive('inspect');
    $service = new InspectReportAudioVideo($probe);
    $pcm = reportPcm(8000);
    $padding = str_repeat("\0", 5 * 1024 * 1024 + 2 - strlen($pcm) - 8);
    $audio = substr_replace($pcm, pack('V', 5 * 1024 * 1024 - 6), 4, 4).'JUNK'.pack('V', strlen($padding)).$padding;
    $video = UploadedFile::fake()->create('video.mp4', 50 * 1024 + 1);

    expect(fn () => $service->inspect(UploadedFile::fake()->createWithContent('audio.wav', $audio)))->toThrow(InvalidReportMedia::class, 'Audio exceeds')
        ->and(fn () => $service->inspect($video))->toThrow(InvalidReportMedia::class, 'Invalid media size');
})->group('FR-007', 'NFR-013');
