<?php

namespace App\Modules\Reporting\DTOs;

final readonly class PreparedReportImageData
{
    public function __construct(
        public string $bytes,
        public string $mimeType,
        public int $width,
        public int $height,
    ) {}
}
