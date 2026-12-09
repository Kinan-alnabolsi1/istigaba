<?php

namespace App\Modules\Reporting\Services\Media;

use App\Modules\Reporting\Exceptions\InvalidReportMedia;
use Illuminate\Support\Facades\Process;
use JsonException;
use RuntimeException;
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

    /**
     * @return array<array-key, mixed>
     */
    public function inspect(string $bytes, string $demuxer, bool $video): array
    {
        if (! in_array($demuxer, ['mp3', 'wav', 'mov'], true)) {
            throw new RuntimeException('The report media demuxer is not permitted.');
        }
        $directory = rtrim(sys_get_temp_dir(), '/\\').DIRECTORY_SEPARATOR.'istigaba-media-'.bin2hex(random_bytes(16));
        if (! @mkdir($directory, 0700)) {
            throw new RuntimeException('Private media staging is unavailable.');
        }
        $input = $directory.DIRECTORY_SEPARATOR.'input';
        try {
            if (@file_put_contents($input, $bytes, LOCK_EX) !== strlen($bytes)) {
                throw new RuntimeException('Private media staging failed.');
            }

            return $this->run($input, $demuxer, $video);
        } finally {
            if (is_file($input)) {
                @unlink($input);
            }
            @rmdir($directory);
        }
    }

    /** @return array<array-key, mixed> */
    private function run(string $input, string $demuxer, bool $video): array
    {
        $entries = $video
            ? 'stream=codec_type,nb_read_frames:stream_disposition=attached_pic'
            : 'stream=codec_type,sample_rate,duration_ts,time_base:frame=nb_samples';
        $read = $video ? ['-count_frames'] : ['-select_streams', 'a', '-show_frames'];
        $mov = $demuxer === 'mov' ? ['-enable_drefs', '0', '-use_absolute_path', '0'] : [];
        $command = [
            $this->executable(), '-v', 'error', '-protocol_whitelist', 'file', '-threads', '1', '-err_detect', 'explode',
            '-f', $demuxer, ...$mov, '-i', $input,
            ...$read, '-show_entries', $entries, '-of', 'json',
        ];

        try {
            $result = Process::timeout(self::TIMEOUT_SECONDS)->env(['LANG' => 'C', 'LC_ALL' => 'C'])->run($command);
        } catch (Throwable) {
            throw new InvalidReportMedia('Media decoder failed or exceeded the time budget.');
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

    private function executable(): string
    {
        $path = config('report-media.ffprobe');

        return is_string($path) && $path !== '' ? $path : 'ffprobe';
    }
}
