<?php

namespace App\Services;

use App\Exceptions\UnsafeInteractiveQueue;
use App\Jobs\RunScanJob;

class InteractiveJourneyQueueSafety
{
    public function validate(?string $connectionName = null, ?int $timeout = null, bool $worker = false): void
    {
        if (! config('crawler.journey_actions_enabled')) {
            $this->reject('Interactive journeys are disabled. An administrator must enable them after configuring a safe queue.');
        }

        $connectionName ??= config('queue.default');
        $connection = config("queue.connections.{$connectionName}");
        $driver = is_array($connection) ? ($connection['driver'] ?? null) : null;

        if ($driver === 'sync') {
            return;
        }

        if (! in_array($driver, ['database', 'redis', 'beanstalkd'], true)) {
            $this->reject('Interactive journeys require a supported database, Redis, Beanstalkd, or synchronous queue.');
        }

        $minimum = ($timeout ?? RunScanJob::TIMEOUT_SECONDS) + 60;
        $retryAfter = $connection['retry_after'] ?? null;
        if (! is_numeric($retryAfter) || (int) $retryAfter < $minimum) {
            $this->reject("Interactive journeys require the queue retry_after to be at least {$minimum} seconds.");
        }

        if ($worker && (
            ! extension_loaded('pcntl')
            || ! function_exists('pcntl_signal_get_handler')
            || ! function_exists('pcntl_async_signals')
            || ! defined('SIGALRM')
            || ! is_callable(pcntl_signal_get_handler(SIGALRM))
            || ! pcntl_async_signals()
        )) {
            $this->reject('Interactive journeys require a queue worker with an active PCNTL timeout handler. Use a persistent queue:work process.');
        }
    }

    private function reject(string $message): never
    {
        throw UnsafeInteractiveQueue::withMessages(['scan_journey_id' => $message]);
    }
}
