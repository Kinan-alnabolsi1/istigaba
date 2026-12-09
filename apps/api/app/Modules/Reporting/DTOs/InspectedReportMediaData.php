<?php

namespace App\Modules\Reporting\DTOs;

final readonly class InspectedReportMediaData
{
    public function __construct(
        public string $mimeType,
        public int $sizeBytes,
        public ?int $audioSamples = null,
        public ?int $sampleRate = null,
    ) {}
}
