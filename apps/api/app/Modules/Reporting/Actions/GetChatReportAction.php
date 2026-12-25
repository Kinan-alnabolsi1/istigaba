<?php

namespace App\Modules\Reporting\Actions;

use App\Modules\Reporting\DTOs\ChatReportData;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class GetChatReportAction
{
    /** A null owner filter is reserved for the authorized operations audience. */
    public function handle(string $reportId, ?string $ownerId, bool $forUpdate = false): ChatReportData
    {
        if (! Str::isUuid($reportId)) {
            throw new ModelNotFoundException;
        }
        $query = DB::table('reports')->where('id', $reportId);
        if ($ownerId !== null) {
            $query->where('reporter_id', $ownerId);
        }
        if ($forUpdate) {
            $query->lockForUpdate();
        }
        $row = $query->first(['id', 'reporter_id', 'is_anonymous', 'current_status']) ?? throw new ModelNotFoundException;

        return new ChatReportData($row->id, $row->reporter_id, $row->is_anonymous, $row->current_status === 'closed');
    }
}
