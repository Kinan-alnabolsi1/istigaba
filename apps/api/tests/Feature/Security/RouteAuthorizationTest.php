<?php

use Database\Seeders\IdentitySeeder;
use Illuminate\Routing\Route as RoutingRoute;
use Illuminate\Support\Facades\Route;
use Tests\Contract\Concerns\ContractValidator;

/*
| NFR-007 (CLAUDE.md §3.2): every API route must carry exactly the authorization middleware its
| contract operation declares. Fails for any route that is not in openapi.yaml, a protected route
| without `auth:api`, a `role:` set different from `x-required-roles`, a missing
| `permission:` for an `x-required-permissions` code, or an `x-rate-limited` operation without a
| named `throttle:` limiter. /health is off-contract (decision B5) and outside /api/v1.
*/

/** @return list<array{method: string, path: string, middleware: list<string>}> */
function apiRoutes(): array
{
    $routes = [];
    /** @var RoutingRoute $route */
    foreach (Route::getRoutes()->getRoutes() as $route) {
        if (! str_starts_with($route->uri(), 'api/v1')) {
            continue;
        }
        foreach ($route->methods() as $method) {
            if ($method === 'HEAD') {
                continue;
            }
            $routes[] = [
                'method' => strtolower($method),
                'path' => '/'.ltrim(substr($route->uri(), strlen('api/v1')), '/'),
                'middleware' => array_values(array_map('strval', $route->gatherMiddleware())),
            ];
        }
    }

    return $routes;
}

/** @param list<string> $middleware @return list<string> */
function middlewareArguments(array $middleware, string $name): array
{
    $args = [];
    foreach ($middleware as $m) {
        if (str_starts_with($m, "{$name}:")) {
            array_push($args, ...explode(',', substr($m, strlen($name) + 1)));
        }
    }
    sort($args);

    return $args;
}

it('NFR-007 the S1 and S2 routes exist (the check is not vacuous)', function () {
    // S1: 12 identity routes; S2 Part A: 6 user routes; B-1: 3 report-type and 3 settings routes;
    // B-2: 3 field-unit routes and 1 audit-log route.
    expect(count(apiRoutes()))->toBeGreaterThanOrEqual(28);
})->group('NFR-007');

it('NFR-007 every permission a route requires is seeded for every role that route allows', function () {
    $missing = [];
    foreach (apiRoutes() as ['method' => $method, 'path' => $path, 'middleware' => $middleware]) {
        foreach (middlewareArguments($middleware, 'role') as $role) {
            $granted = IdentitySeeder::ROLE_PERMISSIONS[$role] ?? [];
            foreach (middlewareArguments($middleware, 'permission') as $code) {
                if (! in_array($code, $granted, true)) {
                    $missing[] = "{$method} {$path}: {$role} lacks {$code}";
                }
            }
        }
    }

    expect($missing)->toBe([]);
})->group('NFR-007', 'FR-004');

it('NFR-007 every API route is a contract operation with matching authorization middleware', function () {
    $paths = ContractValidator::document()['paths'];
    $violations = [];

    foreach (apiRoutes() as ['method' => $method, 'path' => $path, 'middleware' => $middleware]) {
        $operation = $paths[$path][$method] ?? null;
        if (! is_array($operation)) {
            $violations[] = "{$method} {$path}: not in openapi.yaml";

            continue;
        }

        $public = array_key_exists('security', $operation) && $operation['security'] === [];
        $hasAuth = in_array('auth:api', $middleware, true);

        if ($public) {
            if ($hasAuth) {
                $violations[] = "{$method} {$path}: public operation must not require auth";
            }
        } else {
            if (! $hasAuth) {
                $violations[] = "{$method} {$path}: missing auth:api";
            }
            $roles = $operation['x-required-roles'] ?? [];
            sort($roles);
            if (middlewareArguments($middleware, 'role') !== $roles) {
                $violations[] = "{$method} {$path}: role middleware ".json_encode(middlewareArguments($middleware, 'role')).' != '.json_encode($roles);
            }
        }

        $permissions = $operation['x-required-permissions'] ?? [];
        sort($permissions);
        if (middlewareArguments($middleware, 'permission') !== $permissions) {
            $violations[] = "{$method} {$path}: permission middleware ".json_encode(middlewareArguments($middleware, 'permission')).' != '.json_encode($permissions);
        }

        if (($operation['x-rate-limited'] ?? false) === true && middlewareArguments($middleware, 'throttle') === []) {
            $violations[] = "{$method} {$path}: x-rate-limited but no throttle limiter";
        }
    }

    expect($violations)->toBe([]);
})->group('NFR-007', 'NFR-011', 'FR-004');
