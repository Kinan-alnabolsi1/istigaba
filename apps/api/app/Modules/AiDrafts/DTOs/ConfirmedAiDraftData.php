<?php

namespace App\Modules\AiDrafts\DTOs;

use App\Modules\Reporting\DTOs\CitizenReportData;

/** confirmAiDraft result: the confirmed draft, its report, and whether this call was a replay (200). */
final readonly class ConfirmedAiDraftData
{
    public function __construct(
        public AiDraftData $draft,
        public CitizenReportData $report,
        public bool $replayed,
    ) {}
}
