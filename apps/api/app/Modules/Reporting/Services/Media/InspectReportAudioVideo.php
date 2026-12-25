<?php

namespace App\Modules\Reporting\Services\Media;

use App\Modules\Reporting\DTOs\InspectedReportMediaData;
use App\Modules\Reporting\Exceptions\InvalidReportMedia;
use Illuminate\Http\UploadedFile;

final readonly class InspectReportAudioVideo
{
    private const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

    private const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

    private const MAX_AUDIO_SECONDS = 60;

    public function __construct(private ReportMediaProbe $probe) {}

    /** `$probeTimeoutSeconds`: null keeps the 8 s default (manual report, field action); S8 VAL-1. */
    public function inspect(UploadedFile $file, ?int $probeTimeoutSeconds = null): InspectedReportMediaData
    {
        if (! $file->isValid()) {
            throw new InvalidReportMedia('Invalid media upload.');
        }

        $size = $file->getSize();
        if ($size < 1 || $size > self::MAX_VIDEO_BYTES) {
            throw new InvalidReportMedia('Invalid media size.');
        }
        $bytes = @file_get_contents($file->getPathname(), length: self::MAX_VIDEO_BYTES + 1);
        if ($bytes === false || strlen($bytes) !== $size) {
            throw new InvalidReportMedia('Incomplete media upload.');
        }

        $container = ReportMediaStructure::inspect($bytes);
        $video = $container['mime'] === 'video/mp4';
        if (! $video && $size > self::MAX_AUDIO_BYTES) {
            throw new InvalidReportMedia('Audio exceeds the file size limit.');
        }
        $decoded = $probeTimeoutSeconds === null
            ? $this->probe->inspect($bytes, $container['demuxer'], $video)
            : $this->probe->inspect($bytes, $container['demuxer'], $video, $probeTimeoutSeconds);
        $streams = $decoded['streams'] ?? null;
        if (! is_array($streams) || ! array_is_list($streams) || $streams === []) {
            throw new InvalidReportMedia('No verified media stream.');
        }

        if ($video) {
            $this->checkVideo($streams);

            return new InspectedReportMediaData($container['mime'], $size);
        }

        $stream = $streams[0];
        if (count($streams) !== 1 || ! is_array($stream) || ($stream['codec_type'] ?? null) !== 'audio') {
            throw new InvalidReportMedia('Audio must have a verifiable playable stream.');
        }
        $decodedRate = $this->positive($stream['sample_rate'] ?? null);
        if ($decodedRate > intdiv(PHP_INT_MAX, self::MAX_AUDIO_SECONDS)
            || ($container['rate'] !== null && $container['rate'] !== $decodedRate)) {
            throw new InvalidReportMedia('Inconsistent audio sample rate.');
        }
        [$samples, $lastFrame] = $this->samples($decoded['frames'] ?? null, $decodedRate * self::MAX_AUDIO_SECONDS);
        if (($container['exactSamples'] !== null && $samples !== $container['exactSamples'])
            || ($container['maxSamples'] !== null && $samples > $container['maxSamples'])) {
            throw new InvalidReportMedia('Decoded audio disagrees with the container.');
        }
        if ($container['demuxer'] === 'mov') {
            $this->checkTrackDuration($stream, $samples, $decodedRate, $lastFrame);
        }

        return new InspectedReportMediaData($container['mime'], $size, $samples, $decodedRate);
    }

    /** @param list<mixed> $streams */
    private function checkVideo(array $streams): void
    {
        $hasVideo = false;
        foreach ($streams as $stream) {
            if (! is_array($stream)) {
                throw new InvalidReportMedia('Invalid decoded track.');
            }
            $type = $stream['codec_type'] ?? null;
            $attached = is_array($stream['disposition'] ?? null) && ($stream['disposition']['attached_pic'] ?? null) === 1;
            if (($type === 'video' && ! $attached) || $type === 'audio') {
                $this->positive($stream['nb_read_frames'] ?? null);
                $hasVideo = $hasVideo || $type === 'video';
            }
        }
        if (! $hasVideo) {
            throw new InvalidReportMedia('No verified video track.');
        }
    }

    /** @return array{int, int} Total decoded samples and samples in the last frame. */
    private function samples(mixed $frames, int $limit): array
    {
        if (! is_array($frames) || ! array_is_list($frames) || $frames === []) {
            throw new InvalidReportMedia('Audio frame counts are unavailable.');
        }
        $samples = 0;
        foreach ($frames as $frame) {
            $count = $this->positive(is_array($frame) ? ($frame['nb_samples'] ?? null) : null);
            if ($count > $limit - $samples) {
                throw new InvalidReportMedia('Audio exceeds the playable duration limit.');
            }
            $samples += $count;
        }

        return [$samples, $count];
    }

    /** @param array<array-key, mixed> $stream */
    private function checkTrackDuration(array $stream, int $samples, int $rate, int $lastFrame): void
    {
        $timeBase = $stream['time_base'] ?? null;
        if (! is_string($timeBase) || preg_match('/^(\d+)\/(\d+)$/D', $timeBase, $parts) !== 1) {
            throw new InvalidReportMedia('Audio track time base is unavailable.');
        }
        $numerator = $this->positive($parts[1]);
        $denominator = $this->positive($parts[2]);
        $ticks = $this->positive($stream['duration_ts'] ?? null);

        // Android M4A can end partway through the final decoded AAC frame. Only allow a
        // shorter track on a sample clock. The full decoded count already passed the 60 s cap.
        if (($stream['codec_name'] ?? null) === 'aac' && $numerator === 1 && $denominator === $rate
            && $ticks < $samples && $samples - $ticks < min($lastFrame, 1024)) {
            return;
        }

        if ($ticks > intdiv(intdiv(PHP_INT_MAX, $rate), $numerator) || $samples > intdiv(PHP_INT_MAX, $denominator)
            || $ticks * $numerator * $rate !== $samples * $denominator) {
            throw new InvalidReportMedia('Decoded audio disagrees with the track duration.');
        }
    }

    private function positive(mixed $value): int
    {
        $int = is_int($value) || is_string($value) ? filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) : false;
        if ($int === false) {
            throw new InvalidReportMedia('Invalid media measurement.');
        }

        return $int;
    }
}
