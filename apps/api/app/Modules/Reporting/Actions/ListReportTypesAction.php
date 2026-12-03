<?php

namespace App\Modules\Reporting\Actions;

use App\Modules\Identity\Actions\GetUserAccessAction;
use App\Modules\Reporting\DTOs\ReportTypeData;
use App\Modules\Reporting\Queries\ReportTypeQuery;
use Illuminate\Auth\Access\AuthorizationException;

/**
 * listReportTypes (FR-008, D-25). `manual_report` (default) hides the SOS type; `all` includes it and is
 * for Dispatcher and System Administrator only (403 otherwise), as the contract states.
 */
final class ListReportTypesAction
{
    /** Contract: `purpose=all` is allowed for these roles only. */
    private const ALL_PURPOSE_ROLES = ['Dispatcher', 'System Administrator'];

    public function __construct(
        private readonly ReportTypeQuery $types,
        private readonly GetUserAccessAction $access,
    ) {}

    /** @return list<ReportTypeData> */
    public function handle(string $purpose, string $callerId): array
    {
        $all = $purpose === 'all';
        if ($all && ! in_array($this->access->handle($callerId)->role, self::ALL_PURPOSE_ROLES, true)) {
            throw new AuthorizationException;
        }

        return $this->types->list(includeSos: $all);
    }
}
