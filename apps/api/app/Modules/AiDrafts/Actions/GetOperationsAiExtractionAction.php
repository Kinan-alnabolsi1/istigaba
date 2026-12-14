<?php

namespace App\Modules\AiDrafts\Actions;

use App\Modules\AiDrafts\DTOs\OperationsAiExtractionData;
use App\Modules\AiDrafts\Queries\AiDraftQuery;

/** The operations view of the confirmed draft behind a report, or null for a report not created by the assistant. */
final readonly class GetOperationsAiExtractionAction
{
    public function __construct(private AiDraftQuery $drafts) {}

    public function handle(string $reportId): ?OperationsAiExtractionData
    {
        return $this->drafts->operationsExtraction($reportId);
    }
}
