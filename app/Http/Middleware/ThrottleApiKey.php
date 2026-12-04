<?php

namespace App\Http\Middleware;

use App\Models\ApiKey;
use App\Services\ActivityLogger;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Symfony\Component\HttpFoundation\Response;

class ThrottleApiKey
{
    public function handle(Request $request, Closure $next, int $maxAttempts = 120, string $bucket = 'read'): Response
    {
        $apiKey = app(ApiKey::class);
        $rateLimitKey = "api-v1:{$bucket}:{$apiKey->id}";

        if (RateLimiter::tooManyAttempts($rateLimitKey, $maxAttempts)) {
            abort(429, 'API key rate limit exceeded.');
        }

        RateLimiter::hit($rateLimitKey, 60);
        ActivityLogger::apiKeyUsed($apiKey, $request, [
            'route' => $request->route()?->getName(),
            'bucket' => $bucket,
        ]);

        return $next($request);
    }
}
