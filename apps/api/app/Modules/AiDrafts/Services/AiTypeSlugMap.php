<?php

namespace App\Modules\AiDrafts\Services;

use App\Modules\Reporting\Actions\ListReportTypesAction;
use App\Support\Text\Normalize;

/**
 * C1: an ai-service slug → `report_types.id` (H5: Laravel owns this mapping). Each slug names one seeded
 * FR-008 type by category and name (config/ai.php `type_slugs`). A slug that is unknown, or whose type was
 * renamed or recategorised, maps to null and the citizen picks the type. The SOS type is never a target
 * (the manual-report list excludes it, D-25).
 */
final readonly class AiTypeSlugMap
{
    public function __construct(private ListReportTypesAction $types) {}

    public function typeId(?string $slug, string $callerId): ?int
    {
        $target = $slug === null ? null : config("ai.type_slugs.{$slug}");
        if (! is_array($target) || count($target) !== 2 || ! is_string($target[0]) || ! is_string($target[1])) {
            return null;
        }
        $wanted = Normalize::key($target[0])."\0".Normalize::key($target[1]);

        foreach ($this->types->handle('manual_report', $callerId) as $type) {
            if (Normalize::key($type->category)."\0".Normalize::key($type->name) === $wanted) {
                return $type->id;
            }
        }

        return null;
    }
}
