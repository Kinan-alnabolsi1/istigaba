<?php

namespace App\Modules\Settings\Http\Controllers;

use App\Modules\Settings\Actions\GetPublicSettingsAction;
use App\Modules\Settings\Actions\ListSettingsAction;
use App\Modules\Settings\Actions\UpdateSettingAction;
use App\Modules\Settings\DTOs\SettingData;
use App\Modules\Settings\Http\Requests\UpdateSettingRequest;
use App\Modules\Settings\Http\Resources\AdminSettingResource;
use App\Modules\Settings\Http\Resources\PublicSettingsResource;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** System Settings tag: listSettings / updateSetting (FR-036, `settings.manage`) and getPublicSettings (every role). */
final class SettingController
{
    public function index(Request $request, ListSettingsAction $action): JsonResponse
    {
        return new JsonResponse([
            'data' => array_map(fn (SettingData $s) => (new AdminSettingResource($s))->resolve($request), $action->handle()),
        ]);
    }

    public function update(UpdateSettingRequest $request, string $key, UpdateSettingAction $action): AdminSettingResource
    {
        $actorId = $request->user()?->getAuthIdentifier();
        if (! is_string($actorId)) {
            throw new AuthenticationException;
        }

        return new AdminSettingResource($action->handle($key, $request->value(), $actorId, $request->ip()));
    }

    public function public(GetPublicSettingsAction $action): PublicSettingsResource
    {
        return new PublicSettingsResource($action->handle());
    }
}
