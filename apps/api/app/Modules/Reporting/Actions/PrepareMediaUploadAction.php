<?php

namespace App\Modules\Reporting\Actions;

use App\Modules\Reporting\DTOs\PreparedAttachmentData;
use App\Modules\Reporting\Exceptions\InvalidReportMedia;
use App\Modules\Reporting\Services\Media\PrepareReportAttachment;
use Illuminate\Http\UploadedFile;

/**
 * The report media checks (D-23 EXIF/GPS strip, D-24 types, sizes and voice duration) for another module's
 * upload, e.g. the field action attachment (S7-G7). Writes nothing.
 */
final readonly class PrepareMediaUploadAction
{
    public function __construct(private PrepareReportAttachment $media) {}

    /**
     * `$probeTimeoutSeconds`: null keeps the 8 s FFprobe default (field action, S7). The S8 AI path passes its
     * deadline-aware cap (VAL-1 V-a) and catches ReportMediaProbeTimedOut / ReportMediaProbeUnavailable.
     *
     * @throws InvalidReportMedia
     */
    public function handle(UploadedFile $file, ?int $probeTimeoutSeconds = null): PreparedAttachmentData
    {
        return $this->media->prepare($file, $probeTimeoutSeconds);
    }
}
