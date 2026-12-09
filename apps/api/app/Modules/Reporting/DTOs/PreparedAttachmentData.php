<?php

namespace App\Modules\Reporting\DTOs;

/** A validated upload ready to store: processed image bytes, or the verified audio/video file. */
final readonly class PreparedAttachmentData
{
    public function __construct(
        public string $fileType,
        public string $mimeType,
        public string $extension,
        public int $sizeBytes,
        public ?string $bytes = null,
        public ?string $sourcePath = null,
    ) {}
}
