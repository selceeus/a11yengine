<?php

namespace App\Services;

use App\Exceptions\ScanProcessException;
use Symfony\Component\Process\Process;

class LighthouseNetworkProxy
{
    /**
     * @template T
     *
     * @param  callable(int): T  $callback
     * @return T
     */
    public function withProxy(string $url, int $timeout, callable $callback): mixed
    {
        $proxy = new Process(['node', base_path('crawler/lighthouseProxy.js'), $url, (string) $timeout]);
        $proxy->setEnv(config('crawler.process_env'));
        $proxy->setTimeout(10);

        try {
            $proxy->start();
            $output = '';
            $ready = $proxy->waitUntil(function (string $type, string $chunk) use (&$output): bool {
                if ($type === Process::OUT) {
                    $output .= $chunk;
                }

                return str_contains($output, "\n");
            });

            if (! $ready || ! preg_match('/\A([1-9][0-9]{0,4})\r?\n\z/', $output, $matches) || (int) $matches[1] > 65535) {
                throw new ScanProcessException('Lighthouse network proxy could not start: '.trim($proxy->getErrorOutput()));
            }

            $proxy->setTimeout($timeout + 10);

            return $callback((int) $matches[1]);
        } finally {
            $proxy->stop(0);
        }
    }
}
