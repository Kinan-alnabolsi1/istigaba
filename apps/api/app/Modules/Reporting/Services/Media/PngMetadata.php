<?php

namespace App\Modules\Reporting\Services\Media;

use App\Modules\Reporting\Exceptions\InvalidReportMedia;

final class PngMetadata
{
    private const COLOR = ['cHRM', 'gAMA', 'iCCP', 'sBIT', 'sRGB', 'cICP', 'mDCv', 'cLLi'];

    private const BEFORE_DATA = ['bKGD', 'hIST', 'pHYs', 'sPLT', 'tRNS'];

    private const DEPTHS = [0 => [1, 2, 4, 8, 16], 2 => [8, 16], 3 => [1, 2, 4, 8], 4 => [8, 16], 6 => [8, 16]];

    public static function strip(string $input): string
    {
        $length = strlen($input);
        $offset = 8;
        $output = substr($input, 0, $offset);
        $seen = [];
        $palette = 0;
        $color = -1;
        $depth = 0;
        $inData = false;
        $afterData = false;
        $expanded = 0;
        $expectedExpanded = 0;
        $compressed = 0;
        $decoder = inflate_init(ZLIB_ENCODING_DEFLATE);
        if ($decoder === false) {
            throw new InvalidReportMedia('PNG decompressor is unavailable.');
        }

        for ($chunks = 0; $offset + 12 <= $length && $chunks < 8192; $chunks++) {
            $size = (int) unpack('N', $input, $offset)[1];
            $kind = substr($input, $offset + 4, 4);
            $end = $offset + 12 + $size;
            if ($end > $length || ! preg_match('/^[A-Za-z]{2}[A-Z][A-Za-z]$/D', $kind)
                || hash('crc32b', substr($input, $offset + 4, $size + 4), true) !== substr($input, $end - 4, 4)
                || (($chunks === 0) !== ($kind === 'IHDR')) || in_array($kind, ['acTL', 'fcTL', 'fdAT'], true)) {
                break;
            }

            $keep = in_array($kind, self::COLOR, true) || in_array($kind, self::BEFORE_DATA, true)
                || in_array($kind, ['IHDR', 'PLTE', 'IDAT', 'IEND'], true);
            if ((! $keep && ctype_upper($kind[0])) || ($keep && isset($seen[$kind]) && ! in_array($kind, ['IDAT', 'sPLT'], true))) {
                break;
            }
            if ($inData && $kind !== 'IDAT') {
                $afterData = true;
            }
            if (in_array($kind, self::COLOR, true) && ($inData || $palette > 0)) {
                break;
            }
            if (in_array($kind, self::BEFORE_DATA, true) && $inData) {
                break;
            }

            $payload = $offset + 8;
            if ($kind === 'IHDR') {
                if ($size !== 13) {
                    break;
                }
                /** @var array{width: int, height: int, depth: int, color: int, method: int, filter: int, interlace: int} $header */
                $header = unpack('Nwidth/Nheight/Cdepth/Ccolor/Cmethod/Cfilter/Cinterlace', $input, $payload);
                ['width' => $width, 'height' => $height, 'color' => $color, 'depth' => $depth] = $header;
                if ($width < 1 || $height < 1 || $width > intdiv(PrepareReportImage::MAX_DECODE_PIXELS, $height)
                    || ! in_array($depth, self::DEPTHS[$color] ?? [], true) || $header['method'] !== 0
                    || $header['filter'] !== 0 || $header['interlace'] > 1) {
                    break;
                }
                $expectedExpanded = self::scanlineBytes($width, $height, $depth, $color, $header['interlace'] === 1);
            } elseif ($kind === 'PLTE') {
                if ($inData || in_array($color, [0, 4], true) || $size === 0 || $size > 768 || $size % 3 !== 0
                    || isset($seen['bKGD']) || isset($seen['tRNS']) || ($color === 3 && intdiv($size, 3) > (1 << $depth))) {
                    break;
                }
                $palette = intdiv($size, 3);
            } elseif ($kind === 'tRNS') {
                $valid = match ($color) {
                    0 => $size === 2,
                    2 => $size === 6,
                    3 => $size > 0 && $size <= $palette,
                    default => false,
                };
                if (! $valid) {
                    break;
                }
            } elseif ($kind === 'hIST' && ($palette === 0 || $size !== 2 * $palette)) {
                break;
            } elseif ($kind === 'bKGD' && ($color === 3 ? $size !== 1 || ord($input[$payload]) >= $palette : $size !== (in_array($color, [0, 4], true) ? 2 : 6))) {
                break;
            } elseif ($kind === 'IDAT') {
                if ($afterData || ($color === 3 && $palette === 0)) {
                    break;
                }
                $inData = true;
                // Small feeds bound each inflated allocation even for highly compressible data.
                for ($i = 0; $i < $size; $i += 1024) {
                    if (inflate_get_status($decoder) === ZLIB_STREAM_END) {
                        throw new InvalidReportMedia('PNG has extra compressed image data.');
                    }
                    $count = min(1024, $size - $i);
                    $raw = @inflate_add($decoder, substr($input, $payload + $i, $count));
                    $compressed += $count;
                    if ($raw === false || ($expanded += strlen($raw)) > $expectedExpanded
                        || inflate_get_read_len($decoder) !== $compressed) {
                        throw new InvalidReportMedia('Invalid compressed PNG image data.');
                    }
                }
            } elseif ($kind === 'IEND') {
                if ($size === 0 && $end === $length && $inData && inflate_get_status($decoder) === ZLIB_STREAM_END
                    && $expanded === $expectedExpanded) {
                    return $output.substr($input, $offset, 12);
                }
                break;
            }

            if ($keep) {
                $output .= substr($input, $offset, $end - $offset);
            }
            $seen[$kind] = true;
            $offset = $end;
        }

        throw new InvalidReportMedia('Malformed PNG container.');
    }

    private static function scanlineBytes(int $width, int $height, int $depth, int $color, bool $interlaced): int
    {
        $samples = match ($color) {
            2 => 3, 4 => 2, 6 => 4, default => 1
        };
        $passes = $interlaced ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]] : [[0, 0, 1, 1]];
        $bytes = 0;
        foreach ($passes as [$x, $y, $stepX, $stepY]) {
            if ($width > $x && $height > $y) {
                $columns = intdiv($width - $x + $stepX - 1, $stepX);
                $rows = intdiv($height - $y + $stepY - 1, $stepY);
                $bytes += $rows * (1 + intdiv($columns * $samples * $depth + 7, 8));
            }
        }

        return $bytes;
    }
}
