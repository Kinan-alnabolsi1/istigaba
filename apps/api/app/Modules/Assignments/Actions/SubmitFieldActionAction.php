<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\FieldActionData;
use App\Modules\Assignments\Events\FieldActionCreated;
use App\Modules\Assignments\Exceptions\AssignmentNotActive;
use App\Modules\Assignments\Queries\AssignmentWorkflowQuery;
use App\Modules\Assignments\Queries\FieldActionQuery;
use App\Modules\Operations\Exceptions\ReportClosed;
use App\Modules\Reporting\Actions\PrepareMediaUploadAction;
use App\Modules\Reporting\DTOs\PreparedAttachmentData;
use App\Modules\Reporting\Exceptions\InvalidReportMedia;
use App\Support\Exceptions\InvalidStateTransition;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\File;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

/**
 * FR-033 `submitFieldAction` (D-04, S7-D9, S7-G7): a text report and at most one attachment while the mission is
 * `on_site` or `mission_completed` and the report is open. The media passes the report checks (D-23 EXIF/GPS
 * strip, D-24 limits) before anything is written; a stored file is removed again if the transaction fails.
 * No timeline row, audit row or notification.
 */
final readonly class SubmitFieldActionAction
{
    private const ALLOWED = ['on_site', 'mission_completed'];

    public function __construct(
        private ResolveCallerFieldUnitAction $unit,
        private AssignmentWorkflowQuery $workflow,
        private FieldActionQuery $actions,
        private PrepareMediaUploadAction $media,
    ) {}

    public function handle(string $userId, string $assignmentId, string $actionTaken, ?UploadedFile $attachment): FieldActionData
    {
        $unitId = $this->unit->handle($userId);
        $prepared = $attachment === null ? null : $this->prepare($attachment);
        $path = null;

        try {
            $action = DB::transaction(function () use ($userId, $assignmentId, $actionTaken, $prepared, $unitId, &$path): FieldActionData {
                $seen = $this->workflow->find($assignmentId);
                if ($seen === null || $seen->fieldUnitId !== $unitId) {
                    throw new ModelNotFoundException;
                }
                $report = $this->workflow->lockReport($seen->reportId) ?? throw new ModelNotFoundException;
                $assignment = $this->workflow->lock($seen->id) ?? throw new ModelNotFoundException;
                if ($assignment->missionStatus === 'cancelled') {
                    throw new AssignmentNotActive;
                }
                if (! in_array($assignment->missionStatus, self::ALLOWED, true)) {
                    throw new InvalidStateTransition;
                }
                if ($report->status === 'closed') {
                    throw new ReportClosed;
                }

                $id = (string) Str::uuid();
                $path = $prepared === null ? null : $this->store($assignment->id, $id, $prepared);
                $this->actions->insert($id, $assignment->id, $userId, $actionTaken, $path, CarbonImmutable::now());

                return $this->actions->find($id) ?? throw new ModelNotFoundException;
            });
        } catch (Throwable $e) {
            if ($path !== null) {
                Storage::disk('local')->delete($path);
            }
            throw $e;
        }

        // A queue outage must not delete a committed attachment or prompt a duplicate submission.
        try {
            event(new FieldActionCreated($action->reportId));
        } catch (Throwable $e) {
            report($e);
        }

        return $action;
    }

    private function prepare(UploadedFile $file): PreparedAttachmentData
    {
        try {
            return $this->media->handle($file);
        } catch (InvalidReportMedia) {
            throw ValidationException::withMessages(['attachment' => [(string) trans('validation.field_action_attachment_invalid')]]);
        }
    }

    private function store(string $assignmentId, string $id, PreparedAttachmentData $file): string
    {
        $disk = Storage::disk('local');
        $directory = "field-actions/{$assignmentId}";
        $name = "{$id}.{$file->extension}";
        $stored = $file->bytes !== null
            ? $disk->put("{$directory}/{$name}", $file->bytes)
            : $disk->putFileAs($directory, new File((string) $file->sourcePath), $name) !== false;
        if (! $stored) {
            throw new RuntimeException('A field action attachment could not be stored.');
        }

        return "{$directory}/{$name}";
    }
}
