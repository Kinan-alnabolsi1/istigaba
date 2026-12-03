<?php

namespace App\Modules\Reporting\Actions;

use App\Modules\Audit\Actions\RecordAuditEntryAction;
use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\Enums\AuditAction;
use App\Modules\Reporting\DTOs\ReportTypeData;
use App\Modules\Reporting\Enums\SeededReportType;
use App\Modules\Reporting\Exceptions\ProtectedReportType;
use App\Modules\Reporting\Exceptions\ReportTypeTaken;
use App\Modules\Reporting\Models\ReportType;
use App\Modules\Reporting\Queries\ReportTypeQuery;
use App\Support\Text\Normalize;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

/**
 * updateReportType (FR-036, FR-008, D-25, D-31). The SOS type's name and category cannot change (its
 * authority can); no other type may take the reserved SOS name. A duplicate (category, name) is 409
 * `report_type_taken`. Audited as `report_type.update` with the changed fields old and new.
 */
final class UpdateReportTypeAction
{
    public function __construct(
        private readonly ReportTypeQuery $types,
        private readonly RecordAuditEntryAction $audit,
    ) {}

    /** @param array{category?: string, name?: string, responsible_authority?: string} $changes normalized */
    public function handle(int $id, array $changes, string $actorId, ?string $ip): ReportTypeData
    {
        try {
            DB::transaction(function () use ($id, $changes, $actorId, $ip): void {
                $type = ReportType::query()->whereKey($id)->lockForUpdate()->firstOrFail();
                $category = $changes['category'] ?? $type->category;
                $name = $changes['name'] ?? $type->name;

                if ($type->name === SeededReportType::Sos->value) {
                    if ($category !== $type->category || $name !== $type->name) {
                        throw new ProtectedReportType;
                    }
                } elseif (Normalize::key($name) === Normalize::key(SeededReportType::Sos->value)) {
                    throw new ProtectedReportType;
                }
                if ($this->types->nameTaken($category, $name, $type->id)) {
                    throw new ReportTypeTaken;
                }

                $old = [];
                $new = [];
                foreach ($changes as $field => $value) {
                    if ($type->{$field} !== $value) {
                        $old[$field] = $type->{$field};
                        $new[$field] = $value;
                    }
                }
                $type->forceFill($changes)->save();

                $this->audit->handle(new AuditEntryData(
                    action: AuditAction::ReportTypeUpdate,
                    entityType: 'report_type',
                    entityId: (string) $type->id,
                    actorId: $actorId,
                    oldValue: $old === [] ? null : $old,
                    newValue: $new === [] ? null : $new,
                    ipAddress: $ip,
                ));
            });
        } catch (UniqueConstraintViolationException) {
            throw new ReportTypeTaken;
        }

        return $this->types->find($id) ?? throw new \LogicException('Updated report type not found.');
    }
}
