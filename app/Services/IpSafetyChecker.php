<?php

namespace App\Services;

class IpSafetyChecker
{
    /**
     * @return array{host: string, port: int, address: string, literal: bool}|null
     */
    public function resolvePublicAddress(string $url, ?string &$errorMessage = null): ?array
    {
        $scheme = parse_url($url, PHP_URL_SCHEME);
        $host = parse_url($url, PHP_URL_HOST);

        if (! in_array($scheme, ['http', 'https'], true) || ! is_string($host) || $host === '') {
            $errorMessage = 'Could not parse host from URL.';

            return null;
        }

        $host = trim($host, '[]');
        $port = parse_url($url, PHP_URL_PORT) ?? ($scheme === 'https' ? 443 : 80);

        if (filter_var($host, FILTER_VALIDATE_IP)) {
            if (! filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
                $errorMessage = "IP address {$host} is in a private or reserved range.";

                return null;
            }

            return [
                'host' => $host,
                'port' => $port,
                'address' => $host,
                'literal' => true,
            ];
        }

        $resolved = $this->resolveHost($host);

        if ($resolved === false || $resolved === []) {
            $errorMessage = "Hostname {$host} could not be resolved.";

            return null;
        }

        foreach ($resolved as $ip) {
            if (! filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
                $errorMessage = "Hostname {$host} resolves to private or reserved IP {$ip}.";

                return null;
            }
        }

        return [
            'host' => $host,
            'port' => $port,
            'address' => $resolved[0],
            'literal' => false,
        ];
    }

    public function isSafe(string $url, ?string &$errorMessage = null): bool
    {
        return $this->resolvePublicAddress($url, $errorMessage) !== null;
    }

    public function isAllowedLocalCrawlerUrl(string $url): bool
    {
        if (config('crawler.process_env.A11YENGINE_CRAWLER_ENVIRONMENT') !== 'local') {
            return false;
        }

        $origin = parse_url(config('crawler.process_env.A11YENGINE_CRAWLER_LOCAL_ORIGIN', ''));
        $target = parse_url($url);
        if (! is_array($origin) || ! is_array($target)) {
            return false;
        }

        $scheme = strtolower($origin['scheme'] ?? '');
        $host = strtolower($origin['host'] ?? '');
        if (! in_array($scheme, ['http', 'https'], true)
            || ! str_ends_with($host, '.local')
            || isset($origin['user']) || isset($origin['pass'])
            || ! in_array($origin['path'] ?? '', ['', '/'], true)
            || isset($origin['query']) || isset($origin['fragment'])
            || isset($target['user']) || isset($target['pass'])
            || strtolower($target['scheme'] ?? '') !== $scheme
            || strtolower($target['host'] ?? '') !== $host
            || ($target['port'] ?? ($scheme === 'https' ? 443 : 80)) !== ($origin['port'] ?? ($scheme === 'https' ? 443 : 80))) {
            return false;
        }

        $addresses = $this->resolveHost($host);

        return is_array($addresses) && $addresses !== []
            && count(array_unique($addresses)) === 1 && $addresses[0] === '127.0.0.1';
    }

    /** @return list<string>|false */
    protected function resolveHost(string $host): array|false
    {
        return @gethostbynamel($host);
    }
}
