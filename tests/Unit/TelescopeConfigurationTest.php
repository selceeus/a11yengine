<?php

uses(Tests\TestCase::class);

beforeEach(function (): void {
    $this->environment = [];

    foreach (['DB_CONNECTION', 'TELESCOPE_DB_CONNECTION'] as $key) {
        $this->environment[$key] = [
            'env' => $_ENV[$key] ?? null,
            'server' => $_SERVER[$key] ?? null,
            'putenv' => getenv($key),
        ];

        unset($_ENV[$key], $_SERVER[$key]);
        putenv($key);
    }
});

afterEach(function (): void {
    foreach ($this->environment as $key => $values) {
        unset($_ENV[$key], $_SERVER[$key]);

        if ($values['env'] !== null) {
            $_ENV[$key] = $values['env'];
        }

        if ($values['server'] !== null) {
            $_SERVER[$key] = $values['server'];
        }

        putenv($values['putenv'] === false ? $key : $key.'='.$values['putenv']);
    }
});

it('uses the resolved application connection when the environment variable is unavailable', function (string $connection): void {
    config(['database.default' => $connection]);

    $configuration = require config_path('telescope.php');

    expect($configuration['storage']['database']['connection'])->toBe($connection);
})->with(['pgsql', 'sqlite', 'mysql']);

it('allows an explicit Telescope storage connection', function (): void {
    config(['database.default' => 'pgsql']);
    $_ENV['TELESCOPE_DB_CONNECTION'] = 'mysql';

    $configuration = require config_path('telescope.php');

    expect($configuration['storage']['database']['connection'])->toBe('mysql');
});
