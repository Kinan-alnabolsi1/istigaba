<?php

namespace App\Modules\Operations\Actions;

use App\Modules\Notifications\Actions\CreateNotificationAction;
use App\Modules\Notifications\DTOs\NewNotificationData;
use App\Modules\Notifications\Enums\NotificationType;
use App\Modules\Operations\DTOs\OperationsReportData;
use App\Modules\Operations\Events\ReporterReportStatusChanged;
use App\Modules\Operations\Events\ReportStatusChanged;
use App\Modules\Operations\Queries\OperationsReportQuery;
use App\Modules\Operations\Queries\ReportWorkflowQuery;
use App\Support\Exceptions\InvalidStateTransition;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;

/**
 * FR-023, transition row 1: `received` → `under_review` (S6-D14). `under_review` is an idempotent 200 with no
 * write; any other state is 409. Report, timeline and the reporter's `status_update` notification commit
 * together; the events follow the commit (FR-038, also for anonymous reports).
 */
final readonly class StartReportReviewAction
{
    public function __construct(
        private ReportWorkflowQuery $workflow,
        private OperationsReportQuery $reports,
        private CreateNotificationAction $notify,
    ) {}

    public function handle(string $reportId, string $dispatcherId): OperationsReportData
    {
        return DB::transaction(function () use ($reportId, $dispatcherId): OperationsReportData {
            $report = $this->workflow->lock($reportId) ?? throw new ModelNotFoundException;

            if ($report->status === 'received') {
                $at = CarbonImmutable::now();
                $this->workflow->changeStatus($report->id, 'under_review', $dispatcherId, $at);
                $this->notify->handle(new NewNotificationData(
                    userId: $report->reporterId,
                    type: NotificationType::StatusUpdate,
                    title: (string) trans('notifications.status_update.under_review.title', [], 'ar'),
                    body: (string) trans('notifications.status_update.under_review.body', [], 'ar'),
                    reportId: $report->id,
                ));
                $changedAt = $at->toIso8601ZuluString();
                event(new ReportStatusChanged($report->id, 'under_review', 'received', $changedAt, 'Dispatcher', $report->severity, $report->location));
                event(new ReporterReportStatusChanged($report->reporterId, $report->id, 'under_review', $changedAt));
            } elseif ($report->status !== 'under_review') {
                throw new InvalidStateTransition;
            }

            return $this->reports->find($report->id) ?? throw new ModelNotFoundException;
        });
    }
}
