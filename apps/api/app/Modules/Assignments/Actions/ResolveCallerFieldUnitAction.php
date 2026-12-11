<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\Exceptions\NoFieldUnit;
use App\Modules\Identity\Actions\GetUserFieldUnitAction;

/** The caller's own unit for every `/field/*` operation; a representative without one gets 403 (S7-D8). */
final readonly class ResolveCallerFieldUnitAction
{
    public function __construct(private GetUserFieldUnitAction $units) {}

    public function handle(string $userId): int
    {
        return $this->units->handle($userId) ?? throw new NoFieldUnit;
    }
}
