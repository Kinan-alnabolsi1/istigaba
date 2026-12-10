<?php

namespace App\Modules\Notifications\Enums;

/**
 * System notification texts (S6-D9, owner decision 2026-12-11). Rows store the Arabic text (the DBML has no
 * user language); on read the owner's `Accept-Language` picks the language. A stored text that matches no
 * case (e.g. a dispatcher's close reason in a closure body) is returned unchanged.
 */
enum NotificationText: string
{
    case StatusUnderReview = 'status_update.under_review';
    case Closure = 'closure';

    public function title(string $locale = 'ar'): string
    {
        return (string) trans("notifications.{$this->value}.title", [], $locale);
    }

    public function body(string $locale = 'ar'): ?string
    {
        $key = "notifications.{$this->value}.body";
        $text = trans($key, [], $locale);

        return $text === $key ? null : (string) $text;
    }

    /** The case whose stored Arabic title is exactly this text. */
    public static function fromStoredTitle(string $title): ?self
    {
        foreach (self::cases() as $case) {
            if ($case->title() === $title) {
                return $case;
            }
        }

        return null;
    }
}
