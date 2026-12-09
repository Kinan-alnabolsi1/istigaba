<?php

namespace App\Modules\Reporting\Queries;

use App\Modules\Reporting\DTOs\ReportTypeData;
use App\Modules\Reporting\Enums\SeededReportType;
use App\Modules\Reporting\Models\ReportType;
use App\Support\Text\Normalize;

/** Report type reads (FR-008, FR-036). */
final class ReportTypeQuery
{
    /**
     * Ordered by category, then name, in code-point order (COLLATE "C"), so the order does not depend on
     * the database locale.
     *
     * @return list<ReportTypeData>
     */
    public function list(bool $includeSos): array
    {
        return ReportType::query()
            ->when(! $includeSos, fn ($q) => $q->where('name', '!=', SeededReportType::Sos->value))
            ->orderByRaw('category COLLATE "C"')
            ->orderByRaw('name COLLATE "C"')
            ->orderBy('id')
            ->get()
            ->map(fn (ReportType $type): ReportTypeData => self::toData($type))
            ->values()
            ->all();
    }

    public function find(int $id): ?ReportTypeData
    {
        $type = ReportType::query()->find($id);

        return $type === null ? null : self::toData($type);
    }

    /** Exact seeded name (D-25): the SOS type is found by its name, never by id. */
    public function findByName(string $name): ?ReportTypeData
    {
        $type = ReportType::query()->where('name', $name)->first();

        return $type === null ? null : self::toData($type);
    }

    /** True when another type already has the same (category, name) under Normalize::key(). */
    public function nameTaken(string $category, string $name, ?int $exceptId = null): bool
    {
        $wanted = Normalize::key($category)."\0".Normalize::key($name);

        return ReportType::query()
            ->when($exceptId !== null, fn ($q) => $q->whereKeyNot($exceptId))
            ->get(['id', 'category', 'name'])
            ->contains(fn (ReportType $type): bool => Normalize::key($type->category)."\0".Normalize::key($type->name) === $wanted);
    }

    private static function toData(ReportType $type): ReportTypeData
    {
        return new ReportTypeData($type->id, $type->category, $type->name, $type->responsible_authority);
    }
}
