<?php

namespace App\Modules\Reporting\Services\Media;

use App\Modules\Reporting\Exceptions\InvalidReportMedia;
use Generator;

/** Validate container framing before passing upload bytes to a native decoder. */
final class ReportMediaStructure
{
    private const MPEG1_BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];

    private const MPEG2_BITRATES = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];

    private const MP4_BRANDS = ['isom', 'iso2', 'iso3', 'iso4', 'iso5', 'iso6', 'iso7', 'iso8', 'iso9', 'mp41', 'mp42', 'avc1', 'M4A ', 'M4V ', 'dash', 'cmfc', 'cmfs', 'MSNV'];

    /** @return array{mime: string, demuxer: string, exactSamples: ?int, maxSamples: ?int, rate: ?int} */
    public static function inspect(string $bytes): array
    {
        if (str_starts_with($bytes, 'RIFF') && substr($bytes, 8, 4) === 'WAVE') {
            [$samples, $rate] = self::wave($bytes);

            return ['mime' => 'audio/wav', 'demuxer' => 'wav', 'exactSamples' => $samples, 'maxSamples' => null, 'rate' => $rate];
        }
        if (str_starts_with($bytes, 'ID3') || (strlen($bytes) > 1 && $bytes[0] === "\xff" && (ord($bytes[1]) & 0xE0) === 0xE0)) {
            [$maximum, $rate, $exact] = self::mp3($bytes);

            return ['mime' => 'audio/mpeg', 'demuxer' => 'mp3', 'exactSamples' => $exact, 'maxSamples' => $maximum, 'rate' => $rate];
        }
        if (in_array(substr($bytes, 4, 4), ['ftyp', 'free', 'skip', 'wide'], true)) {
            return ['mime' => self::mp4($bytes), 'demuxer' => 'mov', 'exactSamples' => null, 'maxSamples' => null, 'rate' => null];
        }

        throw new InvalidReportMedia('Unsupported audio or video format.');
    }

    /** @return array{int, int} */
    private static function wave(string $bytes): array
    {
        $length = strlen($bytes);
        $format = null;
        $dataSize = null;
        $factSamples = null;
        $offset = 12;
        if (self::u32($bytes, 4, 'V') !== $length - 8) {
            throw new InvalidReportMedia('Incomplete WAV container.');
        }

        while ($offset + 8 <= $length) {
            $type = substr($bytes, $offset, 4);
            $size = self::u32($bytes, $offset + 4, 'V');
            $start = $offset + 8;
            $offset = $start + $size + ($size & 1);
            if ($offset > $length) {
                throw new InvalidReportMedia('Incomplete WAV chunk.');
            }
            if ($type === 'fmt ') {
                if ($format !== null || $size < 16) {
                    throw new InvalidReportMedia('Invalid WAV format chunk.');
                }
                /** @var array{codec: int, channels: int, rate: int, bytesPerSecond: int, align: int, bits: int} $format */
                $format = unpack('vcodec/vchannels/Vrate/VbytesPerSecond/valign/vbits', $bytes, $start);
                if ($format['codec'] === 0xFFFE) {
                    if ($size < 40 || substr($bytes, $start + 26, 14) !== "\0\0\0\0\x10\0\x80\0\0\xaa\0\x38\x9b\x71") {
                        throw new InvalidReportMedia('Invalid extensible WAV codec.');
                    }
                    $format['codec'] = self::u32($bytes, $start + 24, 'V');
                }
            } elseif ($type === 'fact') {
                if ($factSamples !== null || $size < 4) {
                    throw new InvalidReportMedia('Invalid WAV sample count.');
                }
                $factSamples = self::u32($bytes, $start, 'V');
            } elseif ($type === 'data') {
                if ($format === null || $dataSize !== null) {
                    throw new InvalidReportMedia('Invalid WAV data chunk order.');
                }
                $dataSize = $size;
            }
        }
        if ($offset !== $length || $format === null || $dataSize === null || $dataSize === 0 || $format['rate'] < 1
            || $format['channels'] < 1 || $format['align'] < 1 || $dataSize % $format['align'] !== 0) {
            throw new InvalidReportMedia('WAV sample frames are incomplete or misaligned.');
        }
        if (in_array($format['codec'], [1, 3], true)) {
            if ($format['bits'] < 1 || $format['align'] !== $format['channels'] * intdiv($format['bits'] + 7, 8)
                || $format['bytesPerSecond'] !== $format['rate'] * $format['align']) {
                throw new InvalidReportMedia('Invalid PCM alignment or rate.');
            }
            $samples = intdiv($dataSize, $format['align']);
        } else {
            $samples = $factSamples ?? 0;
        }
        if ($samples === 0 || ($factSamples !== null && $samples !== $factSamples)) {
            throw new InvalidReportMedia('Indeterminate WAV sample count.');
        }

        return [$samples, $format['rate']];
    }

    /** @return array{int, int, ?int} */
    private static function mp3(string $bytes): array
    {
        $end = strlen($bytes);
        $start = self::id3Length($bytes);
        if ($end >= 128 && substr($bytes, $end - 128, 3) === 'TAG') {
            $end -= 128;
        }
        if ($end >= 32 && substr($bytes, $end - 32, 8) === 'APETAGEX') {
            $tagSize = self::u32($bytes, $end - 20, 'V');
            if ($tagSize < 32 || $tagSize >= $end - $start) {
                throw new InvalidReportMedia('Invalid MP3 APE metadata length.');
            }
            $end -= $tagSize;
            if ($end - $start >= 32 && substr($bytes, $end - 32, 8) === 'APETAGEX') {
                $end -= 32;
            }
        }

        $rate = 0;
        $frames = 0;
        $headerSamples = 0;
        $samples = 0;
        $xing = null;
        for ($offset = $start; $offset + 4 <= $end;) {
            [$size, $sampleRate, $frameSamples, $xingOffset] = self::mp3Frame($bytes, $offset);
            if ($offset + $size > $end || ($rate !== 0 && $rate !== $sampleRate)) {
                throw new InvalidReportMedia('Incomplete or inconsistent MP3 frame.');
            }
            if ($frames === 0) {
                $xing = self::xingCounts($bytes, $xingOffset, $offset + $size);
                $headerSamples = $xing === null ? 0 : $frameSamples;
            }
            $rate = $sampleRate;
            $frames++;
            $samples += $frameSamples;
            $offset += $size;
        }
        if ($offset !== $end || $frames === 0 || ($xing !== null && (($xing[0] !== null && $xing[0] !== $frames - 1)
            || ($xing[1] !== null && $xing[1] !== $end - $start)))) {
            throw new InvalidReportMedia('MP3 frame counts disagree with the file.');
        }

        $samples -= $headerSamples;
        $padding = $xing[2] ?? null;
        if ($samples < 1 || ($padding !== null && $padding >= $samples)) {
            throw new InvalidReportMedia('MP3 gapless padding exceeds the coded samples.');
        }

        return [$samples, $rate, $padding === null ? null : $samples - $padding];
    }

    private static function id3Length(string $bytes): int
    {
        if (! str_starts_with($bytes, 'ID3')) {
            return 0;
        }
        if (strlen($bytes) < 10 || ! in_array(ord($bytes[3]), [2, 3, 4], true)) {
            throw new InvalidReportMedia('Invalid MP3 ID3 header.');
        }
        $length = 0;
        for ($i = 6; $i < 10; $i++) {
            $value = ord($bytes[$i]);
            if ($value > 127) {
                throw new InvalidReportMedia('Invalid MP3 ID3 length.');
            }
            $length = ($length << 7) + $value;
        }

        return 10 + $length + (ord($bytes[3]) === 4 && (ord($bytes[5]) & 0x10) !== 0 ? 10 : 0);
    }

    /** @return array{int, int, int, int} */
    private static function mp3Frame(string $bytes, int $offset): array
    {
        $flags = ord($bytes[$offset + 1]);
        $settings = ord($bytes[$offset + 2]);
        $version = ($flags >> 3) & 3;
        $rateIndex = ($settings >> 2) & 3;
        $bitrateIndex = $settings >> 4;
        if ($bytes[$offset] !== "\xff" || ($flags & 0xE6) !== 0xE2 || $version === 1 || $rateIndex === 3
            || $bitrateIndex === 0 || $bitrateIndex === 15) {
            throw new InvalidReportMedia('Invalid MP3 frame header.');
        }

        $mpeg1 = $version === 3;
        $rate = intdiv([44100, 48000, 32000][$rateIndex], $mpeg1 ? 1 : ($version === 2 ? 2 : 4));
        $bitrate = ($mpeg1 ? self::MPEG1_BITRATES : self::MPEG2_BITRATES)[$bitrateIndex] * 1000;
        $size = intdiv(($mpeg1 ? 144 : 72) * $bitrate, $rate) + (($settings >> 1) & 1);
        $mono = (ord($bytes[$offset + 3]) >> 6) === 3;
        $sideInfo = ($mpeg1 ? ($mono ? 17 : 32) : ($mono ? 9 : 17));
        $data = $offset + 4 + (($flags & 1) === 0 ? 2 : 0) + $sideInfo;
        if ($size <= $data - $offset) {
            throw new InvalidReportMedia('Invalid MP3 frame length.');
        }

        return [$size, $rate, $mpeg1 ? 1152 : 576, $data];
    }

    /** @return array{?int, ?int, ?int}|null */
    private static function xingCounts(string $bytes, int $offset, int $end): ?array
    {
        if ($offset + 4 > $end || ! in_array(substr($bytes, $offset, 4), ['Xing', 'Info'], true)) {
            return null;
        }
        if ($offset + 8 > $end) {
            throw new InvalidReportMedia('Incomplete MP3 Xing header.');
        }
        $flags = self::u32($bytes, $offset + 4);
        $offset += 8;
        $counts = [];
        foreach ([1, 2] as $flag) {
            if (($flags & $flag) === 0) {
                $counts[] = null;
            } else {
                if ($offset + 4 > $end) {
                    throw new InvalidReportMedia('Incomplete MP3 Xing count.');
                }
                $counts[] = self::u32($bytes, $offset);
                $offset += 4;
            }
        }

        $offset += (($flags & 4) !== 0 ? 100 : 0) + (($flags & 8) !== 0 ? 4 : 0);
        if ($offset > $end) {
            throw new InvalidReportMedia('Incomplete MP3 Xing entries.');
        }
        $padding = null;
        if ($offset + 24 <= $end && in_array(substr($bytes, $offset, 4), ['LAME', 'Lavc', 'Lavf'], true)) {
            $packed = (ord($bytes[$offset + 21]) << 16) | (ord($bytes[$offset + 22]) << 8) | ord($bytes[$offset + 23]);
            if ($packed > 0) {
                $padding = ($packed >> 12) + ($packed & 0xFFF);
            }
        }

        return [$counts[0], $counts[1], $padding];
    }

    private static function mp4(string $bytes): string
    {
        $brands = false;
        $media = false;
        $movie = false;
        $tracks = [];
        foreach (self::boxes($bytes, 0, strlen($bytes)) as [$type, $start, $end]) {
            if ($type === 'ftyp') {
                if ($brands || ! self::mp4Brand($bytes, $start, $end)) {
                    throw new InvalidReportMedia('Unsupported ISO media brand.');
                }
                $brands = true;
            } elseif ($type === 'moov') {
                if ($movie) {
                    throw new InvalidReportMedia('Duplicate MP4 movie description.');
                }
                $movie = true;
                foreach (self::boxes($bytes, $start, $end) as [$child, $first, $last]) {
                    if ($child === 'trak') {
                        $tracks[] = self::mp4Track($bytes, $first, $last);
                    }
                }
            } elseif ($type === 'mdat') {
                $media = $media || $end > $start;
            }
        }
        if (! $brands || ! $movie || ! $media) {
            throw new InvalidReportMedia('Incomplete MP4 container.');
        }

        return match (true) {
            in_array('vide', $tracks, true) => 'video/mp4',
            in_array('soun', $tracks, true) => 'audio/mp4',
            default => throw new InvalidReportMedia('MP4 has no audio or video track.'),
        };
    }

    private static function mp4Brand(string $bytes, int $start, int $end): bool
    {
        if ($end - $start < 8 || ($end - $start) % 4 !== 0) {
            return false;
        }
        if (in_array(substr($bytes, $start, 4), self::MP4_BRANDS, true)) {
            return true;
        }
        for ($offset = $start + 8; $offset < $end; $offset += 4) {
            if (in_array(substr($bytes, $offset, 4), self::MP4_BRANDS, true)) {
                return true;
            }
        }

        return false;
    }

    private static function mp4Track(string $bytes, int $start, int $end): string
    {
        $handler = null;
        $hasEdits = false;
        $hasMedia = false;
        foreach (self::boxes($bytes, $start, $end) as [$type, $first, $last]) {
            if ($type === 'edts') {
                if ($hasEdits) {
                    throw new InvalidReportMedia('Duplicate MP4 edits.');
                }
                $hasEdits = true;
                self::mp4Edits($bytes, $first, $last);
            } elseif ($type === 'mdia') {
                if ($hasMedia) {
                    throw new InvalidReportMedia('Duplicate MP4 track description.');
                }
                $hasMedia = true;
                foreach (self::boxes($bytes, $first, $last) as [$child, $data, $limit]) {
                    if ($child === 'hdlr') {
                        if ($handler !== null || $limit - $data < 24) {
                            throw new InvalidReportMedia('Invalid MP4 track handler.');
                        }
                        $handler = substr($bytes, $data + 8, 4);
                    }
                }
            }
        }

        return $handler ?? throw new InvalidReportMedia('Missing MP4 track handler.');
    }

    private static function mp4Edits(string $bytes, int $start, int $end): void
    {
        $found = false;
        foreach (self::boxes($bytes, $start, $end) as [$type, $first, $last]) {
            if ($type !== 'elst') {
                continue;
            }
            if ($found || $last - $first < 8 || ! in_array($bytes[$first], ["\0", "\1"], true)) {
                throw new InvalidReportMedia('Invalid MP4 edit list.');
            }
            $found = true;
            $entrySize = $bytes[$first] === "\0" ? 12 : 20;
            $count = self::u32($bytes, $first + 4);
            if ($last - $first !== 8 + $count * $entrySize) {
                throw new InvalidReportMedia('Incomplete MP4 edit list.');
            }
        }
    }

    /** @return Generator<int, array{string, int, int}> */
    private static function boxes(string $bytes, int $offset, int $limit): Generator
    {
        while ($offset < $limit) {
            if ($offset + 8 > $limit) {
                throw new InvalidReportMedia('Incomplete MP4 box header.');
            }
            $size = self::u32($bytes, $offset);
            $type = substr($bytes, $offset + 4, 4);
            $header = 8;
            if ($size === 1) {
                if ($offset + 16 > $limit || self::u32($bytes, $offset + 8) !== 0) {
                    throw new InvalidReportMedia('Invalid extended MP4 box length.');
                }
                $size = self::u32($bytes, $offset + 12);
                $header = 16;
            } elseif ($size === 0) {
                $size = $limit - $offset;
            }
            if ($size < $header || $size > $limit - $offset) {
                throw new InvalidReportMedia('Incomplete MP4 box payload.');
            }

            yield [$type, $offset + $header, $offset + $size];
            $offset += $size;
        }
    }

    private static function u32(string $bytes, int $offset, string $format = 'N'): int
    {
        return (int) unpack($format, $bytes, $offset)[1];
    }
}
