<?php

namespace App\Modules\Reporting\DTOs;

use Carbon\CarbonImmutable;

/** Attachment metadata safe for every audience: no storage path and no uploader (H1). */
final readonly class AttachmentData
{
    public function __construct(
        public string $id,
        public string $reportId,
        public string $fileType,
        public ?string $mimeType,
        public ?int $sizeBytes,
        public CarbonImmutable $uploadedAt,
    ) {}
}
