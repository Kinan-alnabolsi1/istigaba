<?php

namespace App\Modules\Notifications\Actions;

use App\Modules\Notifications\DTOs\AreaAlertData;
use App\Modules\Notifications\Queries\AreaAlertQuery;

final readonly class ListAreaAlertsAction
{
    public function __construct(private AreaAlertQuery $alerts) {}

    /** @return array{items:list<AreaAlertData>,total:int} */
    public function handle(?string $owner, int $page, int $size): array
    {
        return $this->alerts->page($owner, $page, $size);
    }
}
