<?php

namespace App\Modules\Reporting\Enums;

/**
 * Report types the system identifies by their seeded name (D-25). The SOS type is used only by SOS
 * reports: hidden from manual selection, and it can be neither renamed nor recategorised; its name is
 * reserved for every other type (compared with Normalize::key(), S2 Q5).
 */
enum SeededReportType: string
{
    case Sos = 'SOS عام';

    /** Seed category (S2 Q1: FR-008 defines none for the SOS type). */
    public function category(): string
    {
        return match ($this) {
            self::Sos => 'طوارئ عامة',
        };
    }

    /**
     * Queue score for this type (FR-022, S5 Q1): severity bases 100/200/300/400 plus offset 95, the
     * highest offset in the approved table, so an SOS outranks every manual type at equal severity.
     */
    public function priorityScore(string $severity): string
    {
        return match ($this) {
            self::Sos => match ($severity) {
                'low' => '195.00',
                'medium' => '295.00',
                'high' => '395.00',
                'critical' => '495.00',
                default => throw new \ValueError("Unknown severity {$severity}."),
            },
        };
    }

    /** Seed responsible authority (docs/seed-proposal.md); admins may change it later. */
    public function authority(): string
    {
        return match ($this) {
            self::Sos => 'غرفة العمليات / الطوارئ العامة',
        };
    }
}
