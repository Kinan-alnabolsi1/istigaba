<?php

namespace App\Modules\Reporting\Services\Media;

use App\Modules\Reporting\Exceptions\InvalidReportMedia;

final class JpegMetadata
{
    public static function strip(string $input): string
    {
        $length = strlen($input);
        $output = "\xff\xd8";
        $offset = 2;
        $scans = 0;
        $frame = false;
        $iccSegments = [];
        $iccCount = 0;
        $hasAdobe = false;
        $hasJfif = false;

        for ($segments = 0; $offset < $length && $segments < 8192; $segments++) {
            $start = $offset;
            $offset += strspn($input, "\xff", $offset);
            if ($offset === $start || $offset >= $length) {
                break;
            }
            $marker = ord($input[$offset++]);
            if ($marker === 0xD9 && $offset === $length && $scans > 0 && count($iccSegments) === $iccCount) {
                return $output."\xff\xd9";
            }
            if ($marker < 0xC0 || ($marker >= 0xD0 && $marker <= 0xD9) || $offset + 2 > $length) {
                break;
            }

            $size = ord($input[$offset]) * 256 + ord($input[$offset + 1]);
            $end = $offset + $size;
            if ($size < 2 || $end > $length) {
                break;
            }
            $payload = $offset + 2;
            if (in_array($marker, [0xC0, 0xC1, 0xC2], true)) {
                if ($frame) {
                    break;
                }
                $frame = true;
            }

            if ($marker === 0xE0 && $size >= 16 && substr_compare($input, "JFIF\0", $payload, 5) === 0) {
                if ($hasJfif || $size !== 16 + 3 * ord($input[$payload + 12]) * ord($input[$payload + 13])) {
                    break;
                }
                $hasJfif = true;
                // Keep the interpretation and density marker, without a private embedded thumbnail.
                $output .= "\xff\xe0\x00\x10".substr($input, $payload, 12)."\x00\x00";
            } elseif ($marker === 0xE2 && $size >= 16 && substr_compare($input, "ICC_PROFILE\0", $payload, 12) === 0) {
                $part = ord($input[$payload + 12]);
                $total = ord($input[$payload + 13]);
                if ($part < 1 || $part > $total || isset($iccSegments[$part]) || ($iccCount !== 0 && $iccCount !== $total)) {
                    break;
                }
                $iccCount = $total;
                $iccSegments[$part] = true;
                $output .= substr($input, $start, $end - $start);
            } elseif ($marker === 0xEE && $size === 14 && substr_compare($input, 'Adobe', $payload, 5) === 0) {
                if ($hasAdobe) {
                    break;
                }
                $hasAdobe = true;
                $output .= substr($input, $start, $end - $start);
            } elseif ($marker < 0xE0 || ($marker > 0xEF && $marker !== 0xFE)) {
                $output .= substr($input, $start, $end - $start);
            }
            $offset = $end;

            if ($marker === 0xDA) {
                if (! $frame || ++$scans > 128) {
                    break;
                }
                $offset = self::scanEnd($input, $end);
                $output .= substr($input, $end, $offset - $end);
            }
        }

        throw new InvalidReportMedia('Malformed JPEG container.');
    }

    private static function scanEnd(string $input, int $offset): int
    {
        $length = strlen($input);
        while (($start = strpos($input, "\xff", $offset)) !== false) {
            $markerOffset = $start + strspn($input, "\xff", $start);
            if ($markerOffset >= $length) {
                break;
            }
            $marker = ord($input[$markerOffset]);
            if ($marker !== 0 && ($marker < 0xD0 || $marker > 0xD7)) {
                return $start;
            }
            $offset = $markerOffset + 1;
        }

        throw new InvalidReportMedia('Truncated JPEG scan.');
    }
}
