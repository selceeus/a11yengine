<?php

namespace App\Jobs;

use App\Domain\Scans\Scan as ScanDomain;
use App\Domain\Scans\ScanConfig;
use App\Enums\ScanStatus;
use App\Events\ScanFailed;
use App\Exceptions\ScanProcessException;
use App\Exceptions\UnsafeInteractiveQueue;
use App\Models\PdfDocument;
use App\Models\Scan;
use App\Models\ScanJourneyStep;
use App\Services\CrawlerRunner;
use App\Services\InteractiveJourneyQueueSafety;
use App\Services\JourneyExecution;
use App\Services\ScanPageDispatcher;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Throwable;

class RunScanJob implements ShouldQueue
{
    use Queueable;

    public const TIMEOUT_SECONDS = 660;

    public bool $deleteWhenMissingModels = true;

    /**
     * Maximum seconds this job may run before being killed by the queue worker.
     * Set slightly above CRAWLER_TIMEOUT so the crawler process exception is
     * always thrown and handled before the queue worker kills the job.
     */
    public int $timeout = self::TIMEOUT_SECONDS;

    /**
     * Number of times the job may be attempted before it is marked as failed.
     */
    public int $tries = 3;

    public bool $failOnTimeout = false;

    /**
     * Seconds to wait between retry attempts (progressive back-off).
     *
     * @var array<int, int>
     */
    public array $backoff = [10, 30];

    public function __construct(public Scan $scan)
    {
        if (($scan->scan_config['journey_has_actions'] ?? false) === true) {
            $this->tries = 1;
            $this->failOnTimeout = true;
        }

        // Prevent a race where this job starts before the dispatching transaction commits
        // and Scan::find() returns null inside handle().
        $this->afterCommit();
    }

    /**
     * Execute the job.
     *
     * Orchestrates the scan lifecycle:
     *  1. Transition scan to Running.
     *  2. Invoke the Node.js axe-core crawler for the property's base URL.
     *  3. Delegate to ScanPageDispatcher which creates per-page stubs and
     *     dispatches a Bus::batch() of RunAxeScanPageJob + RunLighthouseScanJob
     *     for each discovered page.
     *  4. The batch then() callback transitions the scan to Completed once
     *     all per-page jobs finish.
     *
     * Interactive journeys are claimed once and never retried because their
     * actions may already have changed the target site.
     */
    public function handle(
        ScanDomain $scanDomain,
        ScanPageDispatcher $dispatcher,
        CrawlerRunner $crawlerRunner,
    ): void {
        $fresh = Scan::withoutGlobalScopes()->find($this->scan->id);
        if (! $fresh) {
            return;
        }
        $this->scan = $fresh;
        $interactive = ($fresh->scan_config['journey_has_actions'] ?? false) === true;

        if ($interactive) {
            if ($this->attempts() > 1) {
                if (! in_array($fresh->status, [ScanStatus::Completed, ScanStatus::Failed], true)) {
                    $scanDomain->fail($fresh, $this->interactiveFailureMessage());
                }
                $this->fail(new ScanProcessException($this->interactiveFailureMessage()));

                return;
            }

            $claimed = Scan::withoutGlobalScopes()
                ->whereKey($fresh->id)
                ->where('status', ScanStatus::Pending)
                ->update(['status' => ScanStatus::Running, 'started_at' => now()]);
            if ($claimed !== 1) {
                return;
            }
            $this->scan = $fresh->fresh();
        } elseif ($fresh->status !== ScanStatus::Running) {
            $scanDomain->start($fresh);
        }

        $scanConfig = $this->scan->scan_config
            ? ScanConfig::fromArray($this->scan->scan_config)
            : new ScanConfig;

        $crawlUrl = $this->scan->target_url ?? $this->scan->property->base_url;

        if ($this->scan->target_url !== null) {
            $scanConfig = new ScanConfig(maxPages: 1, maxDepth: 1, wcagVersion: $scanConfig->wcagVersion);
        }

        try {
            $journeySteps = null;
            if ($interactive) {
                try {
                    app(InteractiveJourneyQueueSafety::class)->validate(
                        $this->job?->getConnectionName(),
                        $this->timeout,
                        worker: $this->job !== null,
                    );
                } catch (UnsafeInteractiveQueue $e) {
                    logger()->error('Interactive journey queue safety check failed.', [
                        'scan_id' => $this->scan->id,
                        'reason' => $e->getMessage(),
                    ]);
                    throw $e;
                }
            }
            $fingerprint = $this->scan->scan_config['journey_fingerprint'] ?? null;
            if ($this->scan->scan_journey_id === null && $fingerprint !== null) {
                throw new ScanProcessException('The selected journey is no longer available.');
            }

            if ($this->scan->scan_journey_id !== null) {
                $journeyExecution = app(JourneyExecution::class);
                $snapshot = DB::transaction(fn () => $journeyExecution->lockForProperty(
                    $this->scan->property,
                    $this->scan->scan_journey_id,
                ));
                $steps = $snapshot['steps'];
                if ($steps->isEmpty()) {
                    throw new ScanProcessException('The selected journey has no steps.');
                }
                if (
                    ($snapshot['has_actions'] && ! $interactive)
                    || ($interactive && ! $snapshot['has_actions'])
                    || ($interactive && $snapshot['journey']->actions_acknowledged_at === null)
                    || ($fingerprint !== null && (! is_string($fingerprint) || ! hash_equals($fingerprint, $snapshot['fingerprint'])))
                    || ($interactive && $fingerprint === null)
                ) {
                    throw new ScanProcessException('The journey changed or was not approved for this scan.');
                }

                if ($interactive) {
                    if ($this->scan->target_url !== null) {
                        throw new ScanProcessException('An interactive journey cannot use a separate target URL.');
                    }
                    $journeySteps = $journeyExecution->crawlerSteps($steps);
                } elseif ($steps->contains(fn (ScanJourneyStep $step): bool => ! is_string($step->url) || trim($step->url) === '')) {
                    throw new ScanProcessException('The selected journey contains a step without a URL.');
                } else {
                    $scanConfig = new ScanConfig(orderedUrls: $steps->pluck('url')->all(), wcagVersion: $scanConfig->wcagVersion);
                }
            }

            $authProfile = $this->scan->property->authProfiles()
                ->where('is_active', true)
                ->first();

            $pageResults = $crawlerRunner->run(
                $crawlUrl,
                config('crawler.timeout', 300),
                $scanConfig,
                $authProfile,
                $journeySteps,
            );

            if ($interactive) {
                $expectedStates = collect($journeySteps)
                    ->filter(fn (array $step): bool => $step['auditAfter'])
                    ->map(fn (array $step): array => [strtolower($step['key']), $step['position']])
                    ->values()
                    ->all();
                $actualStates = collect($pageResults['pages'])->map(function (mixed $page): array {
                    $state = is_array($page) ? ($page['journeyStep'] ?? null) : null;

                    return is_array($state) && is_string($state['key'] ?? null)
                        ? [strtolower($state['key']), $state['position'] ?? null]
                        : [];
                })->all();
                if ($expectedStates === [] || $actualStates !== $expectedStates) {
                    throw new ScanProcessException('The crawler did not return the expected journey states.');
                }
            }
        } catch (Throwable $e) {
            if ($interactive) {
                $this->failInteractive($scanDomain);
            }
            $scanDomain->fail($this->scan, $e->getMessage());
            throw $e;
        }

        try {
            $dispatcher->dispatch($this->scan, $pageResults['pages']);

            foreach ($pageResults['pdfs'] ?? [] as $pdfUrl) {
                $doc = PdfDocument::create([
                    'scan_id' => $this->scan->id,
                    'property_id' => $this->scan->property_id,
                    'agency_id' => $this->scan->agency_id,
                    'url' => $pdfUrl,
                    'filename' => basename(parse_url($pdfUrl, PHP_URL_PATH) ?? $pdfUrl) ?: null,
                ]);

                ScanPdfJob::dispatch($doc);
            }
        } catch (Throwable $e) {
            if ($interactive) {
                $this->failInteractive($scanDomain);
            }
            throw $e;
        }
    }

    private function interactiveFailureMessage(): string
    {
        return 'Interactive journey failed and was not retried. Actions may already have changed the live site; review the journey before starting a new scan.';
    }

    private function failInteractive(ScanDomain $scanDomain): never
    {
        $exception = new ScanProcessException($this->interactiveFailureMessage());
        $scanDomain->fail($this->scan, $exception->getMessage());
        $this->fail($exception);

        throw $exception;
    }

    /**
     * Handle the final job failure (called after all retries are exhausted).
     *
     * Ensures the scan is always left in a terminal Failed state regardless
     * of which exception surface caused the job to give up. Uses
     * withoutGlobalScopes because queue workers run outside of any
     * authenticated request context.
     */
    public function failed(Throwable $exception): void
    {
        $scan = Scan::withoutGlobalScopes()->find($this->scan->id);

        if (($this->scan->scan_config['journey_has_actions'] ?? false) === true && $scan?->status === ScanStatus::Completed) {
            return;
        }

        if ($scan && $scan->status !== ScanStatus::Failed) {
            $message = ($this->scan->scan_config['journey_has_actions'] ?? false) === true
                ? $this->interactiveFailureMessage()
                : $exception->getMessage();
            (new ScanDomain)->fail($scan, $message);
        }

        if ($scan) {
            ScanFailed::dispatch($scan->fresh());
        }
    }
}
