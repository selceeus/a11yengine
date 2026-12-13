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
