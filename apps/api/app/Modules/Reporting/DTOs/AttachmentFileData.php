<?php

namespace App\Modules\Reporting\DTOs;

/** A stored attachment located for an authorized download. */
final readonly class AttachmentFileData
{
    public function __construct(
        public string $path,
        public string $mimeType,
        public int $sizeBytes,
        public string $downloadName,
    ) {}
}
