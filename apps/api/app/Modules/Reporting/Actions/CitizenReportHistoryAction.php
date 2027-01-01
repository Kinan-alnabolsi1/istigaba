<?php

namespace App\Modules\Reporting\Actions;

use App\Modules\Identity\Actions\CitizenIdentityAction;
use App\Modules\Reporting\Models\Report;

final readonly class CitizenReportHistoryAction
{
    public function __construct(private CitizenIdentityAction $identity) {}

    /** @return array<string,mixed> */
    public function handle(string $reportId, int $page): array
    {
        $visible = Report::query()->where('is_anonymous', false);
        $origin = (clone $visible)->whereKey($reportId)->firstOrFail(['reporter_id']);
        $slice = $visible->where('reporter_id', $origin->reporter_id)
            ->orderByDesc('created_at')->orderByDesc('id')
            ->with('type:id,name')->simplePaginate(10, ['id', 'report_type_id', 'created_at', 'current_status'], 'page', $page);
        $rows = $slice->getCollection();

        return $this->identity->identifiedProfile($origin->reporter_id) + [
            'reports' => $rows->map(static fn (Report $report): array => [
                'id' => $report->id, 'type' => $report->type->name, 'created_at' => $report->created_at->toISOString(),
                'status' => $report->current_status,
            ])->values()->all(),
            'has_more' => $slice->hasMorePages(),
        ];
    }
}
