<?php

namespace App\Modules\AiDrafts\Services;

/**
 * T3 "safe cleanup" (S8 §3.9, A-4): trim, collapse whitespace, remove control and zero-width/format
 * characters. Nothing else changes: no truncation, no normalization form, no rewriting.
 */
final class SourceText
{
    public static function clean(string $text): string
    {
        // Control characters other than whitespace, and format characters (zero-width, bidi marks, BOM).
        $text = (string) preg_replace('/[\p{Cf}]|(?![\t\n\r\f\v])\p{Cc}/u', '', $text);

        return trim((string) preg_replace('/[\s\p{Z}]+/u', ' ', $text), ' ');
    }
}
