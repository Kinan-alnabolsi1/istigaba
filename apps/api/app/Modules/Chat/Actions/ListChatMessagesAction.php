<?php

namespace App\Modules\Chat\Actions;

use App\Modules\Chat\DTOs\ChatFilterData;
use App\Modules\Chat\DTOs\ChatPageData;
use App\Modules\Chat\Queries\ChatMessageQuery;
use App\Modules\Reporting\Actions\GetChatReportAction;

final readonly class ListChatMessagesAction
{
    public function __construct(private GetChatReportAction $reports, private ChatMessageQuery $messages) {}

    public function handle(string $reportId, ?string $ownerId, ChatFilterData $filters): ChatPageData
    {
        return $this->messages->page($this->reports->handle($reportId, $ownerId), $filters, $ownerId === null);
    }
}
