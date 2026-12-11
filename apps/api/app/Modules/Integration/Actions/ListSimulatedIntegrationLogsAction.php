<?php

namespace App\Modules\Integration\Actions;

use App\Modules\Integration\DTOs\SimulatedIntegrationLogData;
use App\Modules\Integration\Queries\SimulatedIntegrationQuery;

/** FR-039 `listSimulatedIntegrationLogs` (S7-D13): newest first, optional assignment filter. */
final readonly class ListSimulatedIntegrationLogsAction
{
    public function __construct(private SimulatedIntegrationQuery $logs) {}

    /** @return array{items: list<SimulatedIntegrationLogData>, total: int} */
    public function handle(?string $assignmentId, int $page, int $perPage): array
    {
        return $this->logs->page($assignmentId, $page, $perPage);
    }
}
