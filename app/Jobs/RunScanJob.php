<?php

namespace App\Jobs;

use App\Domain\Scans\Scan as ScanDomain;
use App\Domain\Scans\ScanConfig;
use App\Enums\ScanJourneyAction;
use App\Enums\ScanStatus;
use App\Events\ScanFailed;
use App\Exceptions\ScanProcessException;
use App\Models\PdfDocument;
use App\Models\Scan;
use App\Models\ScanJourneyStep;
use App\Services\CrawlerRunner;
use App\Services\ScanPageDispatcher;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

class RunScanJob implements ShouldQueue
{
    use Queueable;

    public bool $deleteWhenMissingModels = true;

    /**
     * Maximum seconds this job may run before being killed by the queue worker.
     * Set slightly above CRAWLER_TIMEOUT so the crawler process exception is
     * always thrown and handled before the queue worker kills the job.
     */
    public int $timeout = 660;

    /**
     * Number of times the job may be attempted before it is marked as failed.
     */
    public int $tries = 3;

    /**
     * Seconds to wait between retry attempts (progressive back-off).
     *
     * @var array<int, int>
     */
    public array $backoff = [10, 30];

    public function __construct(public Scan $scan)
    {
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
     * If the crawler process fails the scan is immediately transitioned to
     * Failed, and the exception is re-thrown so the queue worker can apply
     * the configured retry / backoff policy.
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
        if ($fresh->status !== ScanStatus::Running) {
            $scanDomain->start($this->scan);
        }

        $scanConfig = $this->scan->scan_config
            ? ScanConfig::fromArray($this->scan->scan_config)
            : new ScanConfig;

        $crawlUrl = $this->scan->target_url ?? $this->scan->property->base_url;

        if ($this->scan->target_url !== null) {
            $scanConfig = new ScanConfig(maxPages: 1, maxDepth: 1, wcagVersion: $scanConfig->wcagVersion);
        }

        try {
            if ($this->scan->scan_journey_id !== null) {
                $steps = $this->scan->scanJourney->steps()->get(['action', 'url']);
                if ($steps->isEmpty()) {
                    throw new ScanProcessException('The selected journey has no steps.');
                }
                if ($steps->contains(fn (ScanJourneyStep $step): bool => $step->action !== ScanJourneyAction::Visit)) {
                    throw new ScanProcessException('Interactive journey actions are not available yet.');
                }
                if ($steps->contains(fn (ScanJourneyStep $step): bool => ! is_string($step->url) || trim($step->url) === '')) {
                    throw new ScanProcessException('The selected journey contains a step without a URL.');
                }

                $scanConfig = new ScanConfig(orderedUrls: $steps->pluck('url')->all(), wcagVersion: $scanConfig->wcagVersion);
            }

            $authProfile = $this->scan->property->authProfiles()
                ->where('is_active', true)
                ->first();

            $pageResults = $crawlerRunner->run(
                $crawlUrl,
                config('crawler.timeout', 300),
                $scanConfig,
                $authProfile,
            );
        } catch (Throwable $e) {
            $scanDomain->fail($this->scan, $e->getMessage());
            throw $e;
        }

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

        if ($scan && $scan->status !== ScanStatus::Failed) {
            (new ScanDomain)->fail($scan, $exception->getMessage());
        }

        if ($scan) {
            ScanFailed::dispatch($scan->fresh());
        }
    }
}
