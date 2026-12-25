<?php

namespace App\Modules\Chat\Queries;

use App\Modules\Chat\DTOs\ChatFilterData;
use App\Modules\Chat\DTOs\ChatMessageData;
use App\Modules\Chat\DTOs\ChatPageData;
use App\Modules\Identity\Actions\GetChatDisplayNamesAction;
use App\Modules\Reporting\DTOs\ChatReportData;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final readonly class ChatMessageQuery
{
    public function __construct(private GetChatDisplayNamesAction $names) {}

    public function page(ChatReportData $report, ChatFilterData $filters, bool $operations): ChatPageData
    {
        $query = DB::table('chat_messages')->where('report_id', $report->id);
        if ($filters->afterId !== null) {
            $query->where('id', '>', $filters->afterId);
        }
        // Append-only, serialized under the report lock. Bound this page to the count's high-water mark.
        $stats = (clone $query)->selectRaw('count(*) as total, max(id) as last_id')->firstOrFail();
        if (($filters->page - 1) * $filters->perPage >= $stats->total) {
            return new ChatPageData([], (int) $stats->total);
        }
        $rows = $query->where('id', '<=', $stats->last_id)->orderBy('id')->forPage($filters->page, $filters->perPage)
            ->get(['id', 'sender_id', 'message', 'sent_at'])->all();

        return new ChatPageData($this->project($report, array_values($rows), $operations), (int) $stats->total);
    }

    public function one(ChatReportData $report, int $id, bool $operations): ChatMessageData
    {
        $row = DB::table('chat_messages')->where('report_id', $report->id)->where('id', $id)->firstOrFail();

        return $this->project($report, [$row], $operations)[0];
    }

    /**
     * @param  list<object>  $rows
     * @return list<ChatMessageData>
     */
    private function project(ChatReportData $report, array $rows, bool $operations): array
    {
        $visible = [];
        foreach ($rows as $row) {
            if ($operations && ! ($report->anonymous && $row->sender_id === $report->ownerId)) {
                $visible[$row->sender_id] = $row->sender_id;
            }
        }
        $names = $this->names->handle(array_values($visible));
        $messages = [];
        foreach ($rows as $row) {
            $owner = $row->sender_id === $report->ownerId;
            $name = null;
            if ($operations) {
                $name = $owner && $report->anonymous ? 'Anonymous Reporter' : $names[$row->sender_id];
            }
            $messages[] = new ChatMessageData((int) $row->id, $report->id, $owner, $row->message, CarbonImmutable::parse($row->sent_at)->utc()->toIso8601ZuluString(), $name);
        }

        return $messages;
    }
}
