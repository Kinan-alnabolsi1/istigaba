<?php

namespace App\Modules\Reporting\DTOs;

use Illuminate\Http\UploadedFile;

final readonly class ManualReportData
{
    /**
     * @param  array{latitude: float, longitude: float}|null  $location
     * @param  list<UploadedFile>  $attachments  multipart `attachments[]` in request order
     */
    public function __construct(
        public int $reportTypeId,
        public string $description,
        public bool $isAnonymous,
        public ?array $location,
        public ?string $locationText,
        public array $attachments = [],
    ) {}
}
