<?php

namespace App\Modules\Identity\Actions;

use App\Modules\Identity\Queries\UserAccessQuery;

/** Ids of the active Field Unit Representatives of one unit (S7-D7, assignment notifications). */
final readonly class ListUnitRepresentativeIdsAction
{
    public function __construct(private UserAccessQuery $access) {}

    /** @return list<string> */
    public function handle(int $fieldUnitId): array
    {
        return $this->access->activeRepresentativeIds($fieldUnitId);
    }
}
