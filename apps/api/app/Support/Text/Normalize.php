<?php

namespace App\Support\Text;

use Normalizer;

/**
 * Text normalization for admin-managed names (docs/plans/S2.md B1/B2).
 *
 * - singleLine(): what is STORED. Trims and collapses whitespace, nothing else, so the admin's spelling,
 *   case and marks are kept.
 * - key(): only for COMPARING report types (the reserved SOS name, D-25, and duplicate detection). Two
 *   names with the same key count as the same name.
 */
final class Normalize
{
    /** Any whitespace or separator, including no-break and em spaces. */
    private const WHITESPACE = '/[\s\p{Z}]+/u';

    public static function singleLine(string $text): string
    {
        return trim((string) preg_replace(self::WHITESPACE, ' ', $text), ' ');
    }

    /**
     * NFKC (full-width and compatibility forms), then remove format characters (`\p{Cf}`: zero-width and
     * bidi marks) and the Arabic tatweel (U+0640), then remove ALL whitespace, then case-fold.
     *
     * Whitespace is removed rather than collapsed because removing a bidi mark can also remove the only
     * separator: "SOS\u{200F}عام" must equal "SOS عام" (owner test list, rev 3 change 2). As a side effect,
     * names that differ only by spaces ("تسرب غاز" / "تسربغاز") count as duplicates, which is intended.
     */
    public static function key(string $text): string
    {
        $text = Normalizer::normalize($text, Normalizer::FORM_KC);
        $text = (string) preg_replace('/[\p{Cf}\x{0640}]/u', '', is_string($text) ? $text : '');
        $text = (string) preg_replace(self::WHITESPACE, '', $text);

        return mb_convert_case($text, MB_CASE_FOLD, 'UTF-8');
    }
}
