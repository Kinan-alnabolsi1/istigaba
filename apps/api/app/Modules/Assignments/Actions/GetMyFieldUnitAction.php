<?php

namespace App\Modules\Assignments\Actions;

use App\Modules\Assignments\DTOs\FieldUnitData;
use App\Modules\Assignments\Queries\FieldUnitQuery;
use Illuminate\Database\Eloquent\ModelNotFoundException;

/** S7-G1 `getMyFieldUnit`: the caller's own unit as last stored. */
final readonly class GetMyFieldUnitAction
{
    public function __construct(
        private ResolveCallerFieldUnitAction $unit,
        private FieldUnitQuery $units,
    ) {}

    public function handle(string $userId): FieldUnitData
    {
        return $this->units->find($this->unit->handle($userId)) ?? throw new ModelNotFoundException;
    }
}
