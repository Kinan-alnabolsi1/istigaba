<?php

namespace App\Modules\Chat\Actions;

use App\Modules\Chat\DTOs\ChatMessageData;
use App\Modules\Chat\Events\ChatMessageCreated;
use App\Modules\Chat\Exceptions\ChatReportClosed;
use App\Modules\Chat\Queries\ChatMessageQuery;
use App\Modules\Reporting\Actions\GetChatReportAction;
use Illuminate\Support\Facades\DB;

final readonly class SendChatMessageAction
{
    public function __construct(private GetChatReportAction $reports, private ChatMessageQuery $messages) {}

    public function handle(string $reportId, string $senderId, bool $operations, string $message): ChatMessageData
    {
        return DB::transaction(function () use ($reportId, $senderId, $operations, $message): ChatMessageData {
            // CloseReportAction locks this same row. Allocate the next ID only after winning the lock.
            $report = $this->reports->handle($reportId, $operations ? null : $senderId, true);
            if ($report->closed) {
                throw new ChatReportClosed;
            }
            $id = (int) DB::table('chat_messages')->insertGetId([
                'report_id' => $report->id, 'sender_id' => $senderId, 'message' => $message, 'sent_at' => now(),
            ]);
            event(new ChatMessageCreated($report->id, $id));

            return $this->messages->one($report, $id, $operations);
        });
    }
}
