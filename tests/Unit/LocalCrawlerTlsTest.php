<?php

use App\Services\LighthouseNetworkProxy;
use App\Services\LighthouseRunner;
use Illuminate\Support\Facades\Process;

uses(Tests\TestCase::class);

beforeEach(function (): void {
    $proxy = Mockery::mock(LighthouseNetworkProxy::class);
    $proxy->shouldReceive('withProxy')->once()->andReturnUsing(
        fn (string $url, int $timeout, callable $callback) => $callback(12345),
    );
    $this->app->instance(LighthouseNetworkProxy::class, $proxy);
    Process::fake(['*' => Process::result('{"categories":{},"audits":{}}')]);
});

it('relaxes Lighthouse certificates only for the approved local origin', function (string $environment, string $url, bool $relaxed): void {
    config(['crawler.process_env' => [
        'A11YENGINE_CRAWLER_ENVIRONMENT' => $environment,
        'A11YENGINE_CRAWLER_LOCAL_ORIGIN' => 'https://site.local',
    ]]);

    app(LighthouseRunner::class)->run($url, 60);

    Process::assertRan(function ($process) use ($relaxed): bool {
        $flags = collect($process->command)->first(fn (string $argument): bool => str_starts_with($argument, '--chrome-flags='));

        return str_contains($flags, '--ignore-certificate-errors') === $relaxed;
    });
})->with([
    ['local', 'https://site.local/page', true],
    ['local', 'https://SITE.local:443/page', true],
    ['local', 'https://site.local:8443/page', false],
    ['local', 'https://example.com/page', false],
    ['production', 'https://site.local/page', false],
    ['testing', 'https://site.local/page', false],
]);

it('runs bundled Lighthouse directly through Node on Windows', function (): void {
    config(['lighthouse.binary' => base_path('node_modules/.bin/lighthouse.cmd')]);
    app(LighthouseRunner::class)->run('https://example.com', 60);

    Process::assertRan(fn ($process): bool => array_slice($process->command, 0, 2) === [
        'node', base_path('node_modules/lighthouse/cli/index.js'),
    ]);
})->skip(PHP_OS_FAMILY !== 'Windows');

it('preserves a configured custom Lighthouse executable', function (): void {
    config(['lighthouse.binary' => 'custom-lighthouse']);
    app(LighthouseRunner::class)->run('https://example.com', 60);

    Process::assertRan(fn ($process): bool => $process->command[0] === 'custom-lighthouse');
});
