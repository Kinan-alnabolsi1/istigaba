<?php

namespace App\Modules\Reporting\Services\Media;

use App\Modules\Reporting\Exceptions\InvalidReportMedia;

final class WebpMetadata
{
    private const ORDER = ['VP8X' => 0, 'ICCP' => 1, 'ALPH' => 2, 'VP8 ' => 3, 'VP8L' => 3];

    public static function strip(string $input): string
    {
        $length = strlen($input);
        $offset = 12;
        if ((int) unpack('V', $input, 4)[1] !== $length - 8) {
            throw new InvalidReportMedia('Invalid WebP RIFF length.');
        }

        $output = '';
        $seen = [];
        $previous = -1;
        $flags = 0;
        $canvas = null;
        $dimensions = null;
        $format = null;

        for ($chunks = 0; $offset + 8 <= $length && $chunks < 8192; $chunks++) {
            $kind = substr($input, $offset, 4);
            $size = (int) unpack('V', $input, $offset + 4)[1];
            $payload = $offset + 8;
            $end = $payload + $size + ($size & 1);
            if ($end > $length || (($size & 1) && $input[$end - 1] !== "\x00")
                || in_array($kind, ['ANIM', 'ANMF'], true) || isset($seen[$kind])) {
                throw new InvalidReportMedia('Malformed or animated WebP container.');
            }

            $rank = self::ORDER[$kind] ?? null;
            if ($rank !== null) {
                if ($rank <= $previous || ($kind === 'VP8X' && $offset !== 12)) {
                    throw new InvalidReportMedia('Invalid WebP reconstruction order.');
                }
                $previous = $rank;
            }
            if ($kind === 'VP8X') {
                if ($size !== 10 || ((ord($input[$payload]) & 0xC3) !== 0) || substr($input, $payload + 1, 3) !== "\0\0\0") {
                    throw new InvalidReportMedia('Invalid static WebP feature header.');
                }
                $flags = ord($input[$payload]);
                $canvas = [self::uint24($input, $payload + 4) + 1, self::uint24($input, $payload + 7) + 1];
                $output .= substr($input, $offset, 8).chr($flags & ~0x0C).substr($input, $payload + 1, 9);
            } elseif ($kind === 'VP8 ' || $kind === 'VP8L') {
                $format = $kind;
                $dimensions = self::dimensions($input, $payload, $size, $kind);
                $output .= substr($input, $offset, $end - $offset);
            } elseif ($kind === 'ICCP' || $kind === 'ALPH') {
                if ($size < ($kind === 'ICCP' ? 1 : 2)) {
                    throw new InvalidReportMedia('Empty WebP image or profile chunk.');
                }
                $output .= substr($input, $offset, $end - $offset);
            }

            // Unknown RIFF chunks are extensible. Do not carry private payloads forward.
            if ($rank !== null || $kind === 'EXIF' || $kind === 'XMP ') {
                $seen[$kind] = true;
            }
            $offset = $end;
        }

        if ($offset !== $length || $dimensions === null || ($canvas !== null && $canvas !== $dimensions)
            || ($canvas === null && count($seen) !== 1) || (isset($seen['ALPH']) && $format !== 'VP8 ')) {
            throw new InvalidReportMedia('Invalid WebP canvas or image chunks.');
        }

        foreach (['ICCP' => 0x20, 'EXIF' => 0x08, 'XMP ' => 0x04] as $kind => $flag) {
            if ((($flags & $flag) !== 0) !== isset($seen[$kind])) {
                throw new InvalidReportMedia('Inconsistent WebP feature flags.');
            }
        }
        if ($format === 'VP8 ' && (($flags & 0x10) !== 0) !== isset($seen['ALPH'])) {
            throw new InvalidReportMedia('Inconsistent WebP alpha flags.');
        }

        return 'RIFF'.pack('V', strlen($output) + 4).'WEBP'.$output;
    }

    /** @return array{int, int} */
    private static function dimensions(string $input, int $payload, int $size, string $kind): array
    {
        if ($kind === 'VP8L' && $size >= 5 && $input[$payload] === "\x2f") {
            $bits = (int) unpack('V', $input, $payload + 1)[1];
            if (($bits >> 29) === 0) {
                return [($bits & 0x3FFF) + 1, (($bits >> 14) & 0x3FFF) + 1];
            }
        } elseif ($kind === 'VP8 ' && $size >= 10 && (ord($input[$payload]) & 1) === 0
            && substr($input, $payload + 3, 3) === "\x9d\x01\x2a") {
            $width = (int) unpack('v', $input, $payload + 6)[1] & 0x3FFF;
            $height = (int) unpack('v', $input, $payload + 8)[1] & 0x3FFF;
            if ($width > 0 && $height > 0) {
                return [$width, $height];
            }
        }

        throw new InvalidReportMedia('Invalid WebP frame header.');
    }

    private static function uint24(string $bytes, int $offset): int
    {
        return ord($bytes[$offset]) | (ord($bytes[$offset + 1]) << 8) | (ord($bytes[$offset + 2]) << 16);
    }
}
