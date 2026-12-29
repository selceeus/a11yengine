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
     * @param  array<int, array<string, mixed>>|null  $journeySteps
     * @return array{pages: array<int, array{url: string, violations: array<int, mixed>}>, pdfs: array<int, string>}
     *
     * @throws ScanProcessException When the process fails or returns invalid output.
     */
    public function run(
        string $url,
        int $timeout,
        ?ScanConfig $config = null,
        ?ScanAuthProfile $authProfile = null,
        ?array $journeySteps = null,
    ): array {
        $config ??= new ScanConfig;
        $private = $authProfile !== null || $journeySteps !== null;

        if ($authProfile !== null && ! $this->sameOrigin($url, $authProfile->property->base_url)) {
            throw new ScanProcessException('Authentication profiles can only be used on the property’s base origin.');
        }

        $cmd = [
            'node',
            config('crawler.script_path'),
            $url,
            '--wcag-version', $config->wcagVersion ?? 'wcag22',
        ];

        if ($journeySteps !== null) {
            $cmd[] = '--journey-stdin';
        } elseif ($config->orderedUrls !== []) {
            foreach ($config->orderedUrls as $orderedUrl) {
                $cmd[] = '--urls';
                $cmd[] = $orderedUrl;
            }
        } else {
            $cmd[] = '--max-pages';
            $cmd[] = (string) ($config->maxPages ?? 50);
            $cmd[] = '--max-depth';
            $cmd[] = (string) ($config->maxDepth ?? 5);
            if ($config->discoverSitemap === false) {
                $cmd[] = '--no-sitemap';
            }

            foreach ($config->includePatterns as $pattern) {
                $cmd[] = '--include';
                $cmd[] = $pattern;
            }

        }

        $excludePatterns = $config->excludePatterns;
        if ($authProfile !== null) {
            $excludePatterns = array_unique(array_merge($excludePatterns, ['logout', 'signout', 'delete', 'destroy']));
            if ($journeySteps === null) {
                $cmd[] = '--auth-stdin';
            }
        }

        foreach ($excludePatterns as $pattern) {
            $cmd[] = '--exclude';
            $cmd[] = $pattern;
        }

        try {
            $process = Process::timeout($timeout);
            if ($private) {
                $auth = $authProfile === null ? null : [
                    'type' => $authProfile->type->value,
                    'config' => $authProfile->config,
                ];
                $input = $journeySteps === null ? $auth : ['auth' => $auth, 'steps' => $journeySteps];
                $process = Process::input(json_encode($input, JSON_THROW_ON_ERROR))->timeout($timeout);
            }
            $result = $process->env(config('crawler.process_env'))->run($cmd);
        } catch (Throwable $exception) {
            if (! $private) {
                throw $exception;
            }

            throw new ScanProcessException(
                $journeySteps !== null
                    ? 'Interactive journey crawler process failed. Verify the journey and target site.'
                    : 'Authenticated crawler process failed. Verify the profile and target site.',
            );
        }

        if ($result->failed()) {
            if ($private) {
                throw new ScanProcessException(
                    sprintf(
                        $journeySteps !== null
                            ? 'Interactive journey crawler exited with code %d. Verify the journey and target site.'
                            : 'Authenticated crawler exited with code %d. Verify the profile and target site.',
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

        $pages = json_decode($result->output(), true);

        if (! is_array($pages) || ! is_array($pages['pages'] ?? null) || ! is_array($pages['pdfs'] ?? null)) {
            throw new ScanProcessException(
                $private
                    ? 'Crawler returned invalid output for a protected scan.'
                    : 'Crawler returned invalid JSON. Raw output: '.substr($result->output(), 0, 500),
            );
        }

        $secrets = $this->secretVariants($authProfile?->config ?? [], $journeySteps ?? []);

        return $this->redactData($pages, $secrets);
    }

    /**
     * @param  array<string, mixed>  $config
     * @param  array<int, array<string, mixed>>  $journeySteps
     * @return array<int, string>
     */
    private function secretVariants(array $config, array $journeySteps): array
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

        foreach ($journeySteps as $step) {
            if (($step['isSensitive'] ?? false) === true && is_string($step['value'] ?? null) && $step['value'] !== '') {
                $secrets[] = $step['value'];
            }
        }

        $variants = [];
        foreach (array_unique($secrets) as $secret) {
            $urlEncoded = str_replace(
                ['%21', '%27', '%28', '%29', '%2A'],
                ['!', "'", '(', ')', '*'],
                rawurlencode($secret),
            );
            $htmlEncoded = htmlspecialchars($secret, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $jsonEncoded = json_encode($secret, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);

            array_push(
                $variants,
                $secret,
                $urlEncoded,
                preg_replace_callback('/%[0-9A-F]{2}/', fn (array $match): string => strtolower($match[0]), $urlEncoded),
                urlencode($secret),
                $htmlEncoded,
                str_replace('&#039;', '&#39;', $htmlEncoded),
                str_replace('&#039;', '&#x27;', $htmlEncoded),
                substr($jsonEncoded, 1, -1),
            );
        }

        $variants = array_values(array_unique($variants));
        usort($variants, fn (string $left, string $right) => strlen($right) <=> strlen($left));

        return $variants;
    }

    /**
     * @param  array<int, string>  $secrets
     */
    private function redactData(mixed $value, array $secrets, ?string $parentKey = null): mixed
    {
        if (is_string($value)) {
            return $parentKey === 'journeyStep.key' ? $value : str_replace($secrets, '[REDACTED]', $value);
        }

        if (is_array($value)) {
            foreach ($value as $key => $child) {
                $childKey = is_string($key) ? ($parentKey === 'journeyStep' ? "journeyStep.{$key}" : $key) : null;
                $value[$key] = $this->redactData($child, $secrets, $childKey);
            }
        }

        return $value;
    }

    public function sameOrigin(string $url, string $propertyUrl): bool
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
