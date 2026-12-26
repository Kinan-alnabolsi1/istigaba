<?php

namespace App\Modules\Reporting\Services\Media;

use App\Modules\Reporting\Exceptions\InvalidReportMedia;
use App\Modules\Reporting\Exceptions\ReportMediaProbeTimedOut;
use App\Modules\Reporting\Exceptions\ReportMediaProbeUnavailable;
use Illuminate\Process\Exceptions\ProcessTimedOutException;
use Illuminate\Support\Facades\Process;
use InvalidArgumentException;
use JsonException;
use RuntimeException;
use Symfony\Component\Process\ExecutableFinder;
use Throwable;

/**
 * Runs FFprobe on one staged upload (S3 A04, simplified 2026-12-09).
 *
 * Works the same on native Windows (local dev) and Linux (production). The input is staged in a
 * private temporary directory that is always removed. Only the local file protocol is allowed,
 * the run has a wall-clock budget, and diagnostics are discarded so no media metadata is logged.
 */
class ReportMediaProbe
{
    private const TIMEOUT_SECONDS = 8;

    private const OUTPUT_LIMIT = 2 * 1024 * 1024;

    /** Exit codes for a program that could not be run at all: POSIX not executable / not found, Windows cmd not found. */
    private const CANNOT_RUN_EXIT_CODES = [126, 127, 9009];

    /**
     * @return array<array-key, mixed>
     */
    public function inspect(string $bytes, string $demuxer, bool $video, ?int $timeoutSeconds = null): array
    {
        // S8 VAL-1: optional per-call limit (the AI path passes its deadline-aware cap); default 8 s.
        $timeout = $timeoutSeconds ?? self::TIMEOUT_SECONDS;
        if ($timeout < 1) {
            throw new InvalidArgumentException('The media probe timeout must be at least one second.');
        }
        if (! in_array($demuxer, ['mp3', 'wav', 'mov'], true)) {
            throw new RuntimeException('The report media demuxer is not permitted.');
        }
        $directory = (string) config('report-media.staging');
        if (is_link($directory) || (! is_dir($directory) && ! @mkdir($directory, 0700, true) && ! is_dir($directory))) {
            throw new RuntimeException('Private media staging is unavailable.');
        }
        $input = $directory.DIRECTORY_SEPARATOR.bin2hex(random_bytes(16)).'.probe';
        $stream = @fopen($input, 'x+b');
        if ($stream === false) {
            throw new RuntimeException('Private media staging is unavailable.');
        }
        try {
            // Keep a shared lease while FFprobe reads. The recovery job requires an exclusive lock.
            if (! flock($stream, LOCK_EX) || fwrite($stream, $bytes) !== strlen($bytes)
                || ! fflush($stream) || ! flock($stream, LOCK_SH)) {
                throw new RuntimeException('Private media staging failed.');
            }

            return $this->run($input, $demuxer, $video, $timeout);
        } finally {
            fclose($stream);
            @unlink($input);
        }
    }

    /** @return array<array-key, mixed> */
    private function run(string $input, string $demuxer, bool $video, int $timeout): array
    {
        $entries = $video
            ? 'stream=codec_type,nb_read_frames:stream_disposition=attached_pic'
            : 'stream=codec_type,codec_name,sample_rate,duration_ts,time_base:frame=nb_samples';
        $read = $video ? ['-count_frames'] : ['-select_streams', 'a', '-show_frames'];
        $mov = $demuxer === 'mov' ? ['-enable_drefs', '0', '-use_absolute_path', '0'] : [];
        $command = [
            $this->executable(), '-v', 'error', '-protocol_whitelist', 'file', '-threads', '1', '-err_detect', 'explode',
            '-f', $demuxer, ...$mov, '-i', $input,
            ...$read, '-show_entries', $entries, '-of', 'json',
        ];

        try {
            $result = Process::timeout($timeout)->env(['LANG' => 'C', 'LC_ALL' => 'C'])->run($command);
        } catch (ProcessTimedOutException) {
            throw new ReportMediaProbeTimedOut('Media decoder exceeded the time budget.');
        } catch (Throwable) {
            throw new ReportMediaProbeUnavailable('Media decoder could not be started.');
        }
        if (! $result->successful()
            && (in_array($result->exitCode(), self::CANNOT_RUN_EXIT_CODES, true) || ! $this->executableExists())) {
            throw new ReportMediaProbeUnavailable('Media decoder could not be started.');
        }
        $output = $result->output();
        if (! $result->successful() || $result->errorOutput() !== '' || strlen($output) > self::OUTPUT_LIMIT) {
            throw new InvalidReportMedia('Media decode failed.');
        }
        try {
            $decoded = json_decode($output, true, 16, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw new InvalidReportMedia('Media decode was indeterminate.');
        }
        if (! is_array($decoded)) {
            throw new InvalidReportMedia('Media decode results are unavailable.');
        }

        return $decoded;
    }

    /** Checked only after a failed run, so faked processes in tests never depend on the host's PATH. */
    private function executableExists(): bool
    {
        $executable = $this->executable();
        if (str_contains($executable, '/') || str_contains($executable, '\\')) {
            return is_file($executable);
        }

        return (new ExecutableFinder)->find($executable) !== null;
    }

    private function executable(): string
    {
        $path = config('report-media.ffprobe');

        return is_string($path) && $path !== '' ? $path : 'ffprobe';
    }
}
