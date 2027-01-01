<?php

namespace App\Modules\Reporting\Http\Controllers;

use App\Modules\Reporting\Actions\CitizenReportHistoryAction;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class CitizenProfileController
{
    public function show(Request $request, string $reportId, CitizenReportHistoryAction $action): JsonResponse
    {
        $request->validate(['page' => ['sometimes', 'integer', 'min:1', 'max:1000000']]);

        return response()->json($action->handle($reportId, $request->integer('page', 1)))->header('Cache-Control', 'private, no-store');
    }
}
