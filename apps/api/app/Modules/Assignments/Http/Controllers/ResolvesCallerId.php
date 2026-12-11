<?php

namespace App\Modules\Assignments\Http\Controllers;

use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\Request;

/** The authenticated caller's id (the route already ran `auth:api`). */
trait ResolvesCallerId
{
    private static function callerId(Request $request): string
    {
        $id = $request->user()?->getAuthIdentifier();

        return is_string($id) ? $id : throw new AuthenticationException;
    }
}
