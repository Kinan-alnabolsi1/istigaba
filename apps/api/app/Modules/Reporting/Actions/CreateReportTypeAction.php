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
 * createReportType (FR-036, FR-008). Input arrives normalized (Normalize::singleLine). A name equal to the
 * SOS type's under Normalize::key() is 409 `protected_report_type`; a duplicate (category, name) is 409
 * `report_type_taken`, also when the database catches it. Audited as `report_type.create`.
 */
final class CreateReportTypeAction
{
    public function __construct(
        private readonly ReportTypeQuery $types,
        private readonly RecordAuditEntryAction $audit,
    ) {}

    public function handle(string $category, string $name, string $authority, string $actorId, ?string $ip): ReportTypeData
    {
        if (Normalize::key($name) === Normalize::key(SeededReportType::Sos->value)) {
            throw new ProtectedReportType;
        }
        if ($this->types->nameTaken($category, $name)) {
            throw new ReportTypeTaken;
        }

        try {
            $id = DB::transaction(function () use ($category, $name, $authority, $actorId, $ip): int {
                $type = ReportType::query()->create([
                    'category' => $category, 'name' => $name, 'responsible_authority' => $authority,
                ]);

                $this->audit->handle(new AuditEntryData(
                    action: AuditAction::ReportTypeCreate,
                    entityType: 'report_type',
                    entityId: (string) $type->id,
                    actorId: $actorId,
                    newValue: ['category' => $category, 'name' => $name, 'responsible_authority' => $authority],
                    ipAddress: $ip,
                ));

                return $type->id;
            });
        } catch (UniqueConstraintViolationException) {
            throw new ReportTypeTaken;
        }

        return $this->types->find($id) ?? throw new \LogicException('Created report type not found.');
    }
}
