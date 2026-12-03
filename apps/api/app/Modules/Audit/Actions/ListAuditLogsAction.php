<?php

namespace App\Modules\Audit\Actions;

use App\Modules\Audit\DTOs\AuditLogData;
use App\Modules\Audit\DTOs\AuditLogFilterData;
use App\Modules\Audit\Queries\AuditLogQuery;
use Illuminate\Pagination\LengthAwarePaginator;

/** listAuditLogs (FR-035): read-only search of the audit log for the System Administrator with `audit.view`. */
final class ListAuditLogsAction
{
    public function __construct(private readonly AuditLogQuery $logs) {}

    /** @return LengthAwarePaginator<int, AuditLogData> */
    public function handle(AuditLogFilterData $filter): LengthAwarePaginator
    {
        return $this->logs->paginate($filter);
    }
}
