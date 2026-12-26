<?php

namespace App\Modules\Notifications\Actions;

use App\Modules\Notifications\DTOs\AreaAlertData;
use App\Modules\Notifications\Queries\AreaAlertQuery;

final readonly class GetGeographicAlertAction
{
    public function __construct(private AreaAlertQuery $alerts) {}

    public function handle(string $id): AreaAlertData
    {
        return $this->alerts->one($id, true);
    }
}
