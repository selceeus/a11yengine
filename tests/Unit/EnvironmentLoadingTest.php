<?php

use Illuminate\Foundation\Bootstrap\LoadEnvironmentVariables;
use Illuminate\Support\Env;
use Illuminate\Support\Str;

beforeEach(function (): void {
    $this->probeKey = 'A11YENGINE_ENV_PROBE_'.Str::upper(Str::random(8));
    $this->environmentPath = sys_get_temp_dir().DIRECTORY_SEPARATOR.'a11yengine-env-'.Str::random(12);

    mkdir($this->environmentPath);
    file_put_contents($this->environmentPath.DIRECTORY_SEPARATOR.'.env', $this->probeKey."=loaded\n");
});

afterEach(function (): void {
    unset($_ENV[$this->probeKey], $_SERVER[$this->probeKey]);
    putenv($this->probeKey);

    @unlink($this->environmentPath.DIRECTORY_SEPARATOR.'.env');
    @rmdir($this->environmentPath);
});

it('keeps dotenv values out of the shared process environment', function (): void {
    $app = require dirname(__DIR__, 2).'/bootstrap/app.php';
    $app->useEnvironmentPath($this->environmentPath);

    (new LoadEnvironmentVariables)->bootstrap($app);

    expect(Env::get($this->probeKey))->toBe('loaded')
        ->and($_ENV[$this->probeKey] ?? null)->toBe('loaded')
        ->and(getenv($this->probeKey))->toBeFalse();
});

it('passes local crawler settings only to local child processes', function (string $environment): void {
    $values = [
        'APP_ENV' => $environment,
        'CRAWLER_LOCAL_ORIGIN' => 'https://site.local',
    ];
    $originals = [];

    try {
        foreach ($values as $key => $value) {
            $originals[$key] = [$_ENV[$key] ?? null, $_SERVER[$key] ?? null];
            $_ENV[$key] = $value;
            $_SERVER[$key] = $value;
        }

        $configuration = require dirname(__DIR__, 2).'/config/crawler.php';

        expect($configuration['process_env'])->toBe([
            'A11YENGINE_CRAWLER_ENVIRONMENT' => $environment,
            'A11YENGINE_CRAWLER_LOCAL_ORIGIN' => $environment === 'local' ? 'https://site.local' : '',
        ]);
    } finally {
        foreach ($originals as $key => [$environmentValue, $serverValue]) {
            unset($_ENV[$key], $_SERVER[$key]);
            if ($environmentValue !== null) {
                $_ENV[$key] = $environmentValue;
            }
            if ($serverValue !== null) {
                $_SERVER[$key] = $serverValue;
            }
        }
    }
})->with(['local', 'production', 'testing']);
