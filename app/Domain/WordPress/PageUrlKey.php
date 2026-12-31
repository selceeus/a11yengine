<?php

namespace App\Domain\WordPress;

/**
 * Mirrors the WordPress plugin's url_key: only scheme/host casing, default port
 * and fragment are normalised. Hosts are never mapped to one another.
 */
class PageUrlKey
{
    public static function hash(string $url): ?string
    {
        $key = self::for($url);

        return $key === null ? null : hash('sha256', $key);
    }

    public static function for(string $url): ?string
    {
        $parts = parse_url($url);

        if (! is_array($parts) || empty($parts['scheme']) || empty($parts['host']) || isset($parts['user']) || isset($parts['pass'])) {
            return null;
        }

        $scheme = strtolower($parts['scheme']);

        if (! in_array($scheme, ['http', 'https'], true)) {
            return null;
        }

        $port = (int) ($parts['port'] ?? ($scheme === 'https' ? 443 : 80));
        $path = ($parts['path'] ?? '') !== '' ? $parts['path'] : '/';
        $query = isset($parts['query']) ? '?'.$parts['query'] : '';

        return $scheme.'://'.strtolower($parts['host']).':'.$port.$path.$query;
    }
}
