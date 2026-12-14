<?php

namespace App\Modules\AiDrafts\DTOs;

use App\Modules\AiDrafts\Enums\InputMode;
use App\Modules\Reporting\DTOs\ReportTypeData;

/**
 * Contract `OperationsAiExtraction` (FR-023, Q9): what operators see of a confirmed AI draft. Only the confirmed
 * description (T5) and the extracted fields; never the source text, a transcript, audio, model versions,
 * confidences or anything identifying (§3.9, D-22).
 */
final readonly class OperationsAiExtractionData
{
    public function __construct(
        public InputMode $inputMode,
        public ?ReportTypeData $extractedType,
        public ?string $extractedSeverity,
        public ?string $extractedLocationText,
        public ?string $extractedDescription,
    ) {}
}
