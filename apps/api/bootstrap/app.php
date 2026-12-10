<?php

use App\Modules\Reporting\Http\Middleware\RecordFailedRevealAttempt;
use App\Modules\Reporting\Http\Middleware\ValidateReportUploadSize;
use App\Support\Broadcasting\RequirePrivateChannel;
use App\Support\Exceptions\ErrorRenderer;
use App\Support\Health\HealthController;
use App\Support\Http\NoStore;
use App\Support\Http\SecurityHeaders;
use App\Support\Http\SetLocaleFromAcceptLanguage;
use App\Support\RequestId\RequestIdMiddleware;
use Illuminate\Contracts\Auth\Middleware\AuthenticatesRequests;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Support\Facades\Route;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        commands: __DIR__.'/../routes/console.php',
        // Module routes are loaded by each app/Modules/<Module>/<Module>ServiceProvider under /api/v1.
        // GET /health: outside /api/v1 and outside the contract (decision B5). Replaces Laravel's /up.
        then: function (): void {
            Route::get('/health', HealthController::class)->name('health');
        },
    )
    // S6-D5: POST /broadcasting/auth (transport endpoint, outside /api/v1 and the REST contract). Bearer JWT,
    // the default per-user limit; each channel rule re-checks role, permission and is_active.
    ->withBroadcasting(__DIR__.'/../routes/channels.php', ['middleware' => ['auth:api', 'throttle:authenticated', RequirePrivateChannel::class]])
    ->withMiddleware(function (Middleware $middleware): void {
        // Global, outermost first: every response gets a request id, security headers and a locale.
        $middleware->prepend([RequestIdMiddleware::class, SecurityHeaders::class, SetLocaleFromAcceptLanguage::class, ValidateReportUploadSize::class]);
        // Passwords are never trimmed (the framework already skips `password`/`current_password`).
        $middleware->trimStrings(except: ['new_password']);
        // FR-037 / D-29 (docs/plans/S4.md §1.1): `no-store` wraps authentication so 401 is covered too, and the
        // failed-attempt recorder sits right after authentication, around throttle, role and permission.
        $middleware->prependToPriorityList(before: AuthenticatesRequests::class, prepend: NoStore::class);
        $middleware->appendToPriorityList(after: AuthenticatesRequests::class, append: RecordFailedRevealAttempt::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        ErrorRenderer::register($exceptions);
    })->create();
