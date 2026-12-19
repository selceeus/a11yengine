<?php

namespace App\Services;

use CurlHandle;
use RuntimeException;

class SafePdfDownloader
{
    public const MAX_BYTES = 20 * 1024 * 1024;

    public function __construct(private readonly IpSafetyChecker $checker) {}

    public function download(string $url): string
    {
        if (strlen($url) > 8192 || ! filter_var($url, FILTER_VALIDATE_URL)
            || ! in_array(parse_url($url, PHP_URL_SCHEME), ['http', 'https'], true)
            || preg_match('/[\x00-\x20\x7f\\\\]/', $url)
            || parse_url($url, PHP_URL_USER) !== null
            || parse_url($url, PHP_URL_PASS) !== null) {
            throw new RuntimeException('PDF URL is invalid or contains credentials.');
        }

        $host = trim((string) parse_url($url, PHP_URL_HOST), '[]');

        if (! filter_var($host, FILTER_VALIDATE_IP)
            && preg_match('/^(?:(?:0x[0-9a-f]+|[0-9]+)\.)*(?:0x[0-9a-f]+|[0-9]+)\.?$/i', $host)) {
            throw new RuntimeException('PDF URL contains an ambiguous numeric host.');
        }

        $resolution = $this->checker->resolvePublicAddress($url);

        if ($resolution === null || ! $this->isPublicAddress($resolution['address'])) {
            throw new RuntimeException('PDF URL blocked by SSRF protection.');
        }

        if (! extension_loaded('curl')) {
            throw new RuntimeException('Safe PDF download requires the cURL extension.');
        }

        $body = '';
        $headerBytes = 0;
        $error = null;
        $address = str_contains($resolution['address'], ':')
            ? "[{$resolution['address']}]" : $resolution['address'];

        $status = $this->transfer($url, [
            CURLOPT_RESOLVE => $resolution['literal'] ? [] : ["{$resolution['host']}:{$resolution['port']}:{$address}"],
            CURLOPT_PROXY => '',
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_MAXREDIRS => 0,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_LOW_SPEED_LIMIT => 1024,
            CURLOPT_LOW_SPEED_TIME => 10,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_HTTPHEADER => ['Accept: application/pdf', 'Accept-Encoding: identity'],
            CURLOPT_HTTP_CONTENT_DECODING => false,
            CURLOPT_HEADERFUNCTION => function (CurlHandle $handle, string $header) use (&$headerBytes, &$error): int {
                $headerBytes += strlen($header);

                if ($headerBytes > 65536) {
                    $error = 'PDF download response headers exceed the size limit.';
                } elseif (preg_match('/^HTTP\/\S+\s+(\d+)/i', $header, $matches)
                    && (int) $matches[1] >= 300) {
                    $error = 'PDF download failed: redirects and HTTP errors are not allowed.';
                } elseif (preg_match('/^Content-Length:\s*(\d+)/i', $header, $matches)
                    && (float) $matches[1] > self::MAX_BYTES) {
                    $error = 'PDF download exceeds the 20 MiB size limit.';
                } elseif (preg_match('/^Content-Encoding:\s*(.+)/i', $header, $matches)
                    && strtolower(trim($matches[1])) !== 'identity') {
                    $error = 'PDF download returned an unsupported content encoding.';
                }

                return $error === null ? strlen($header) : 0;
            },
            CURLOPT_WRITEFUNCTION => function (CurlHandle $handle, string $chunk) use (&$body, &$error): int {
                if (strlen($body) + strlen($chunk) > self::MAX_BYTES) {
                    $error = 'PDF download exceeds the 20 MiB size limit.';

                    return 0;
                }

                $body .= $chunk;

                return strlen($chunk);
            },
        ]);

        if ($error !== null) {
            throw new RuntimeException($error);
        }

        if ($status !== 200) {
            throw new RuntimeException('PDF download failed or timed out.');
        }

        if (! str_contains(substr($body, 0, 1024), '%PDF-')) {
            throw new RuntimeException('PDF download did not return a PDF document.');
        }

        return $body;
    }

    /**
     * A fresh cURL handle ensures every connection uses the checked address.
     *
     * @param  array<int, mixed>  $options
     */
    protected function transfer(string $url, array $options): int
    {
        $handle = curl_init($url);

        try {
            if (! curl_setopt_array($handle, $options)) {
                return 0;
            }
            $result = curl_exec($handle);

            return $result === false ? 0 : (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
        } finally {
            curl_close($handle);
        }
    }

    private function isPublicAddress(string $address): bool
    {
        if (! filter_var($address, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            return false;
        }

        $packed = inet_pton($address);

        if (strlen($packed) === 16) {
            return (ord($packed[0]) & 0xE0) === 0x20
                && substr($packed, 0, 2) !== "\x20\x02"
                && ! (substr($packed, 0, 2) === "\x20\x01" && ord($packed[2]) < 2)
                && substr($packed, 0, 4) !== "\x20\x01\x0d\xb8";
        }

        $first = ord($packed[0]);
        $second = ord($packed[1]);

        return $first !== 0 && $first < 224
            && ! ($first === 100 && $second >= 64 && $second <= 127)
            && ! ($first === 192 && $second === 0)
            && ! ($first === 192 && $second === 88 && ord($packed[2]) === 99)
            && ! ($first === 198 && in_array($second, [18, 19], true))
            && ! ($first === 198 && $second === 51 && ord($packed[2]) === 100)
            && ! ($first === 203 && $second === 0 && ord($packed[2]) === 113);
    }
}
