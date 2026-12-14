<?php

namespace App\Modules\AiDrafts\DTOs;

/**
 * /extract result as Laravel keeps it. Confidences are deliberately dropped (G4: null is the only
 * low-confidence signal, no score is ever stored or shown).
 */
final readonly class ExtractionData
{
    public function __construct(
        public ?string $typeSlug,
        public ?string $severity,
        public ?string $locationText,
        public string $nlpModelVersion,
    ) {}
}
