<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\FieldActionFileData;
use App\Modules\Assignments\Queries\AssignmentQuery;
use App\Modules\Assignments\Queries\FieldActionQuery;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * S7-D1 field action attachment downloads: scoped to an assignment of the caller's unit (field) or to a report
 * (operations, the route already checked `report.view`). Missing, foreign or attachment-less → 404.
 */
final readonly class GetFieldActionAttachmentFileAction
{
    private const MIME = [
        'jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'mp4' => 'video/mp4',
        'm4a' => 'audio/mp4', 'mp3' => 'audio/mpeg', 'wav' => 'audio/wav',
    ];

    public function __construct(
        private ResolveCallerFieldUnitAction $unit,
        private AssignmentQuery $assignments,
        private FieldActionQuery $actions,
    ) {}

    public function forField(string $userId, string $assignmentId, string $fieldActionId): FieldActionFileData
    {
        $assignment = $this->assignments->fieldSummary($assignmentId, $this->unit->handle($userId)) ?? throw new ModelNotFoundException;

        return $this->file($fieldActionId, $this->actions->attachmentPath($fieldActionId, $assignment->id, null));
    }

    public function forOperations(string $reportId, string $fieldActionId): FieldActionFileData
    {
        if (! Str::isUuid($reportId)) {
            throw new ModelNotFoundException;
        }

        return $this->file($fieldActionId, $this->actions->attachmentPath($fieldActionId, null, $reportId));
    }

    private function file(string $fieldActionId, ?string $path): FieldActionFileData
    {
        if ($path === null) {
            throw new ModelNotFoundException;
        }
        $disk = Storage::disk('local');
        if (! $disk->exists($path)) {
            throw new RuntimeException('A stored field action attachment is missing.');
        }
        $extension = strtolower(pathinfo($path, PATHINFO_EXTENSION));

        return new FieldActionFileData(
            $disk->path($path),
            self::MIME[$extension] ?? 'application/octet-stream',
            (int) $disk->size($path),
            "field-action-{$fieldActionId}.".($extension === '' ? 'bin' : $extension),
        );
    }
}
