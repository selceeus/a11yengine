<?php

use App\Http\Middleware\EnforcePasswordChange;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\SetCurrentAgency;
use App\Http\Middleware\SetTenant;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Support\Env;

/*
 * Thread-safe PHP SAPIs (e.g. Apache mod_php on Windows) share one process
 * environment between concurrent requests, and PHP removes putenv() values
 * when each request ends. Keeping dotenv values in per-request $_ENV/$_SERVER
 * prevents one request from erasing another request's configuration.
 */
Env::disablePutenv();

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        channels: __DIR__.'/../routes/channels.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->encryptCookies(except: ['appearance', 'sidebar_state']);

        $middleware->validateCsrfTokens(except: ['telescope/*']);

        $middleware->web(append: [
            HandleAppearance::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
            SetCurrentAgency::class,
            EnforcePasswordChange::class,
        ]);

        $middleware->alias([
            'tenant' => SetTenant::class,
            'mcp.auth' => \App\Http\Middleware\VerifyMcpToken::class,
            'api.key' => \App\Http\Middleware\VerifyApiKey::class,
            'api.key.throttle' => \App\Http\Middleware\ThrottleApiKey::class,
        ]);

    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->dontFlash([
            'username',
            'password',
            'headers_json',
            'cookies_json',
            'storage_state_json',
            'steps',
        ]);
    })->create();
