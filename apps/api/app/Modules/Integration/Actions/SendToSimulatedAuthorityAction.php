<?php

namespace App\Modules\Integration\Actions;

use App\Modules\Integration\Jobs\ExchangeWithSimulatedAuthority;

/** FR-039: queue the simulated authority exchange of an assignment; it runs only after the caller's commit. */
final class SendToSimulatedAuthorityAction
{
    public function handle(string $assignmentId): void
    {
        ExchangeWithSimulatedAuthority::dispatch($assignmentId);
    }
}
