<?php

namespace App\Services;

use App\Domain\Scans\ScanConfig;
use App\Exceptions\ScanProcessException;
use App\Models\ScanAuthProfile;
use Illuminate\Support\Facades\Process;
use Throwable;

class CrawlerRunner
{
    /**
     * Run the Node.js axe-core crawler against the given URL and return the
     * parsed results, including discovered page results and PDF URLs.
     *
     * The crawler process is expected to write a JSON object to stdout:
     *
     * ```json
     * {
     *   "pages": [
     *     { "url": "https://example.com/page", "violations": [...] }
     *   ],
     *   "pdfs": ["https://example.com/doc.pdf"]
     * }
     * ```
     *
     * @param  string  $url  The base URL to crawl.
     * @param  int  $timeout  Maximum seconds to wait for the process.
     * @return array{pages: array<int, array{url: string, violations: array<int, mixed>}>, pdfs: array<int, string>}
     *
     * @throws ScanProcessException When the process fails or returns invalid output.
     */
    public function run(
        string $url,
        int $timeout,
        ?ScanConfig $config = null,
        ?ScanAuthProfile $authProfile = null,
    ): array {
        $config ??= new ScanConfig;

        if ($authProfile !== null && ! $this->sameOrigin($url, $authProfile->property->base_url)) {
            throw new ScanProcessException('Authentication profiles can only be used on the property’s base origin.');
        }

        $cmd = [
            'node',
            config('crawler.script_path'),
            $url,
            '--wcag-version', $config->wcagVersion ?? 'wcag22',
        ];

        if ($config->orderedUrls !== []) {
            foreach ($config->orderedUrls as $orderedUrl) {
                $cmd[] = '--urls';
                $cmd[] = $orderedUrl;
            }
        } else {
            $cmd[] = '--max-pages';
            $cmd[] = (string) ($config->maxPages ?? 50);
            $cmd[] = '--max-depth';
            $cmd[] = (string) ($config->maxDepth ?? 5);

            foreach ($config->includePatterns as $pattern) {
                $cmd[] = '--include';
                $cmd[] = $pattern;
            }

        }

        $excludePatterns = $config->excludePatterns;
        if ($authProfile !== null) {
            $excludePatterns = array_unique(array_merge($excludePatterns, ['logout', 'signout', 'delete', 'destroy']));
            $cmd[] = '--auth-stdin';
        }

        foreach ($excludePatterns as $pattern) {
            $cmd[] = '--exclude';
            $cmd[] = $pattern;
        }

        try {
            $process = Process::timeout($timeout);
            if ($authProfile !== null) {
                $process = Process::input(json_encode([
                    'type' => $authProfile->type->value,
                    'config' => $authProfile->config,
                ], JSON_THROW_ON_ERROR))->timeout($timeout);
            }
            $result = $process->run($cmd);
        } catch (Throwable $exception) {
            if ($authProfile === null) {
                throw $exception;
            }

            throw new ScanProcessException(
                'Authenticated crawler process failed. Verify the profile and target site.',
                previous: $exception,
            );
        }

        if ($result->failed()) {
            if ($authProfile !== null) {
                throw new ScanProcessException(
                    sprintf(
                        'Authenticated crawler exited with code %d. Verify the profile and target site.',
                        $result->exitCode(),
                    ),
                );
            }

            throw new ScanProcessException(
                sprintf(
                    'Crawler process exited with code %d: %s',
                    $result->exitCode(),
                    trim($result->errorOutput()) ?: '(no error output)',
                ),
            );
        }

        $output = $authProfile === null
            ? $result->output()
            : $this->redactSecrets($result->output(), $authProfile->config);
        $pages = json_decode($output, true);

        if (! is_array($pages) || ! array_key_exists('pages', $pages) || ! array_key_exists('pdfs', $pages)) {
            throw new ScanProcessException(
                $authProfile === null
                    ? 'Crawler returned invalid JSON. Raw output: '.substr($result->output(), 0, 500)
                    : 'Authenticated crawler returned invalid output.',
            );
        }

        return $pages;
    }

    /**
     * @param  array<string, mixed>  $config
     */
    private function redactSecrets(string $output, array $config): string
    {
        $secrets = [];
        foreach (['username', 'password'] as $key) {
            if (is_string($config[$key] ?? null) && $config[$key] !== '') {
                $secrets[] = $config[$key];
            }
        }

        foreach ($config['headers'] ?? [] as $value) {
            if (is_string($value) && $value !== '') {
                $secrets[] = $value;
            }
        }

        foreach ($config['cookies'] ?? [] as $cookie) {
            if (is_string($cookie['value'] ?? null) && $cookie['value'] !== '') {
                $secrets[] = $cookie['value'];
            }
        }

        $collectStorageSecrets = function (mixed $value) use (&$collectStorageSecrets, &$secrets): void {
            if (! is_array($value)) {
                return;
            }

            foreach ($value as $key => $child) {
                if ($key === 'value' && is_string($child) && $child !== '') {
                    $secrets[] = $child;
                } else {
                    $collectStorageSecrets($child);
                }
            }
        };
        $collectStorageSecrets($config['storage_state'] ?? []);

        usort($secrets, fn (string $left, string $right) => strlen($right) <=> strlen($left));

        return str_replace($secrets, '[REDACTED]', $output);
    }

    private function sameOrigin(string $url, string $propertyUrl): bool
    {
        $urlParts = parse_url($url);
        $propertyParts = parse_url($propertyUrl);
        if (! is_array($urlParts) || ! is_array($propertyParts)) {
            return false;
        }

        $urlScheme = strtolower($urlParts['scheme'] ?? '');
        $propertyScheme = strtolower($propertyParts['scheme'] ?? '');
        $defaultPorts = ['http' => 80, 'https' => 443];
        $urlPort = $urlParts['port'] ?? ($defaultPorts[$urlScheme] ?? null);
        $propertyPort = $propertyParts['port'] ?? ($defaultPorts[$propertyScheme] ?? null);

        return in_array($urlScheme, ['http', 'https'], true)
            && $urlScheme === $propertyScheme
            && strtolower($urlParts['host'] ?? '') === strtolower($propertyParts['host'] ?? '')
            && $urlPort === $propertyPort;
    }
}
