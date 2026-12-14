<?php

namespace App\Modules\AiDrafts\DTOs;

use App\Modules\AiDrafts\Enums\AiDraftStatus;
use App\Modules\AiDrafts\Enums\InputMode;
use App\Modules\Reporting\DTOs\ReportTypeData;
use Carbon\CarbonImmutable;

/**
 * Contract `AiDraft` for its author (FR-016). Carries no model version, confidence, expiry or identity:
 * only what CitizenAiDraftResource may show (§3.9).
 */
final readonly class AiDraftData
{
    public function __construct(
        public string $id,
        public InputMode $inputMode,
        public ?string $inputText,
        public ?ReportTypeData $extractedType,
        public ?string $extractedSeverity,
        public ?string $extractedLocationText,
        public ?string $extractedDescription,
        public bool $isAnonymous,
        public AiDraftStatus $status,
        public ?string $reportId,
        public ?CarbonImmutable $confirmedAt,
        public CarbonImmutable $createdAt,
    ) {}
}
