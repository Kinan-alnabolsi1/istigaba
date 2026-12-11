<?php

namespace App\Modules\Assignments\DTOs;

/** A stored field action attachment ready to stream. */
final readonly class FieldActionFileData
{
    public function __construct(
        public string $path,
        public string $mimeType,
        public int $sizeBytes,
        public string $downloadName,
    ) {}
}
