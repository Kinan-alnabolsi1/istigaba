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
    /** S7-D7, reporter: mission transitions (FR-032, FR-038). */
    case StatusEnRoute = 'status_update.en_route';
    case StatusOnSite = 'status_update.on_site';
    case StatusMissionCompleted = 'status_update.mission_completed';
    /** S7-D7, reporter: assignment and reassignment (FR-026, FR-038). */
    case ReporterAssigned = 'assignment.reporter_assigned';
    case ReporterReassigned = 'assignment.reporter_reassigned';
    /** S7-D7, unit representatives: new mission, cancelled by reassignment (D-01) or by early closure (D-03). */
    case UnitNewMission = 'assignment.unit_new_mission';
    case UnitMissionReassigned = 'assignment.unit_mission_reassigned';
    case UnitMissionClosed = 'assignment.unit_mission_closed';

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

    /**
     * The case whose stored Arabic title is exactly this text. Two cases may share a title (a cancelled mission),
     * so the stored body decides between them when it matches one; otherwise the first case with that title.
     */
    public static function fromStored(string $title, ?string $body): ?self
    {
        $first = null;
        foreach (self::cases() as $case) {
            if ($case->title() !== $title) {
                continue;
            }
            if ($body !== null && $case->body() === $body) {
                return $case;
            }
            $first ??= $case;
        }

        return $first;
    }
}
