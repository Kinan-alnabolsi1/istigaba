<?php

namespace App\Modules\AiDrafts\Services;

/**
 * FR-014, FR-015. Local voice analysis only. Never use this copy as the
 * author's transcript, initial description, or a confirmed report.
 */
final class VoiceAnalysisText
{
    // Keep the article, attached preposition and conjunction. Only a known
    // landmark followed by the agreeing adjective permits this qaf spelling.
    private const LANDMARKS = [
        '/(?<![\p{L}\p{M}\p{N}_])([وف]?[بع]?ال(?:سوق|كراج|جسر|جامع|فرن)) ال[أا]ديم(?![\p{L}\p{M}\p{N}_])/u' => '$1 القديم',
        '/(?<![\p{L}\p{M}\p{N}_])([وف]?[بع]?ال(?:مدرسة|حارة|محطة)) ال[أا]ديمة(?![\p{L}\p{M}\p{N}_])/u' => '$1 القديمة',
    ];

    public static function fromTranscript(string $source): string
    {
        $text = preg_replace(array_keys(self::LANDMARKS), array_values(self::LANDMARKS), $source) ?? $source;

        // حريب can be a name. Require an affirmative clause and nearby
        // corroboration in the same sentence. Do not infer an incident label.
        if (! str_contains($text, 'حريب') || self::hasUncertainContext($text)) {
            return $text;
        }

        return preg_replace(
            '/(^|[،,.!؛:]\s*)في حريب(?= ب(?:ال)?مستودع(?!\p{L})[^.!؛]{0,64} (?:والدخان طالع|بدنا الدفاع المدني)(?!\p{L}))/u',
            '$1في حريق',
            $text,
        ) ?? $text;
    }

    private static function hasUncertainContext(string $text): bool
    {
        // A denial of injuries is compatible with a fire. Ignore it only
        // for the ambiguity check. Never remove negation from the input.
        $context = preg_replace('/(?<!\p{L})و?ما ?في [إا]صابات(?!\p{L})/u', ' ', $text) ?? $text;

        return preg_match('/[؟?]|(?<!\p{L})[وف]?(?:ما|مافي|مو|مش|لا|لم|ليس|مافيش|بدون)(?!\p{L})/u', $context) !== 0;
    }
}
