<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\Queries\AssignmentQuery;
use App\Modules\Reporting\Actions\GetReportAttachmentFileAction;
use App\Modules\Reporting\DTOs\AttachmentFileData;
use Illuminate\Database\Eloquent\ModelNotFoundException;

/** S7-D1 `downloadFieldReportAttachment`: an attachment of the report of an assignment of the caller's unit. */
final readonly class GetFieldReportAttachmentFileAction
{
    public function __construct(
        private ResolveCallerFieldUnitAction $unit,
        private AssignmentQuery $assignments,
        private GetReportAttachmentFileAction $files,
    ) {}

    public function handle(string $userId, string $assignmentId, string $attachmentId): AttachmentFileData
    {
        $assignment = $this->assignments->fieldSummary($assignmentId, $this->unit->handle($userId)) ?? throw new ModelNotFoundException;

        return $this->files->handle($assignment->reportId, $attachmentId, null);
    }
}
