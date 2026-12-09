<?php

namespace App\Modules\Reporting\Actions;

use App\Modules\Reporting\DTOs\AttachmentData;
use App\Modules\Reporting\DTOs\CitizenReportData;
use App\Modules\Reporting\DTOs\ManualReportData;
use App\Modules\Reporting\DTOs\PreparedAttachmentData;
use App\Modules\Reporting\DTOs\ReportTypeData;
use App\Modules\Reporting\DTOs\TimelineEntryData;
use App\Modules\Reporting\Enums\SeededReportType;
use App\Modules\Reporting\Events\ReportCreated;
use App\Modules\Reporting\Exceptions\InvalidReportMedia;
use App\Modules\Reporting\Exceptions\SosTypeNotAllowed;
use App\Modules\Reporting\Models\Report;
use App\Modules\Reporting\Models\ReportAttachment;
use App\Modules\Reporting\Models\ReportTimeline;
use App\Modules\Reporting\Queries\ReportTypeQuery;
use App\Modules\Reporting\Services\Media\PrepareReportAttachment;
use Illuminate\Http\File;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use MatanYadaev\EloquentSpatial\Enums\Srid;
use MatanYadaev\EloquentSpatial\Objects\Point;
use RuntimeException;
use Throwable;

/**
 * FR-007 manual report: the report, its first `received` timeline row and every attachment are one
 * logical operation. Media is validated before anything is written (422 `attachments.N`). Files are
 * written to the private disk inside the transaction and removed again if anything fails.
 */
final class CreateManualReportAction
{
    public function __construct(
        private readonly ReportTypeQuery $types,
        private readonly PrepareReportAttachment $media,
    ) {}

    public function handle(string $citizenId, ManualReportData $data): CitizenReportData
    {
        $type = $this->manualType($data->reportTypeId);
        $prepared = $this->prepareAttachments($data);
        $directory = null;

        try {
            return DB::transaction(function () use ($citizenId, $data, $type, $prepared, &$directory): CitizenReportData {
                $location = $data->location;
                $report = Report::query()->create([
                    'reporter_id' => $citizenId,
                    'report_type_id' => $type->id,
                    'source' => 'manual',
                    'is_anonymous' => $data->isAnonymous,
                    'description' => $data->description,
                    'location' => $location === null ? null : new Point($location['latitude'], $location['longitude'], Srid::WGS84),
                    'location_text' => $data->locationText,
                    'current_status' => 'received',
                ]);
                $timeline = ReportTimeline::query()->create([
                    'report_id' => $report->id,
                    'status' => $report->current_status,
                    'changed_at' => $report->created_at,
                ]);

                $directory = "reports/{$report->id}";
                $attachments = [];
                foreach ($prepared as $file) {
                    $attachments[] = $this->store($report, $directory, $file);
                }

                event(new ReportCreated($report->id));

                return new CitizenReportData(
                    id: $report->id,
                    type: $type,
                    source: $report->source,
                    status: $report->current_status,
                    isAnonymous: $data->isAnonymous,
                    description: $data->description,
                    location: $location,
                    locationText: $data->locationText,
                    createdAt: $report->created_at,
                    timeline: [new TimelineEntryData($timeline->status, $timeline->changed_at)],
                    attachments: $attachments,
                );
            });
        } catch (Throwable $e) {
            if ($directory !== null) {
                Storage::disk('local')->deleteDirectory($directory);
            }
            throw $e;
        }
    }

    private function manualType(int $id): ReportTypeData
    {
        $type = $this->types->find($id);
        if ($type === null) {
            throw ValidationException::withMessages([
                'report_type_id' => trans('validation.exists', ['attribute' => trans('validation.attributes.report_type_id')]),
            ]);
        }
        if ($type->name === SeededReportType::Sos->value) {
            throw new SosTypeNotAllowed;
        }

        return $type;
    }

    /** @return list<PreparedAttachmentData> */
    private function prepareAttachments(ManualReportData $data): array
    {
        $prepared = [];
        $errors = [];
        foreach ($data->attachments as $index => $file) {
            try {
                $prepared[] = $this->media->prepare($file);
            } catch (InvalidReportMedia) {
                $errors["attachments.{$index}"] = [(string) trans('validation.report_attachment_invalid', ['position' => $index + 1])];
            }
        }
        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }

        return $prepared;
    }

    private function store(Report $report, string $directory, PreparedAttachmentData $file): AttachmentData
    {
        $id = (string) Str::uuid();
        $name = "{$id}.{$file->extension}";
        $disk = Storage::disk('local');
        $stored = $file->bytes !== null
            ? $disk->put("{$directory}/{$name}", $file->bytes)
            : $disk->putFileAs($directory, new File((string) $file->sourcePath), $name) !== false;
        if ($stored !== true) {
            throw new RuntimeException('A report attachment could not be stored.');
        }

        $attachment = ReportAttachment::query()->create([
            'id' => $id,
            'report_id' => $report->id,
            'file_url' => "{$directory}/{$name}",
            'file_type' => $file->fileType,
            'mime_type' => $file->mimeType,
            'size_bytes' => $file->sizeBytes,
            'uploaded_at' => $report->created_at,
        ]);

        return new AttachmentData($id, $report->id, $file->fileType, $file->mimeType, $file->sizeBytes, $attachment->uploaded_at);
    }
}
