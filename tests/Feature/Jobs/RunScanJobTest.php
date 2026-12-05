<?php

use App\Domain\Scans\QueueScan;
use App\Domain\Scans\Scan as ScanDomain;
use App\Enums\ScanJourneyAction;
use App\Enums\ScanStatus;
use App\Exceptions\ScanProcessException;
use App\Exceptions\UnsafeInteractiveQueue;
use App\Jobs\RunScanJob;
use App\Models\Agency;
use App\Models\Finding;
use App\Models\Organization;
use App\Models\Property;
use App\Models\Scan;
use App\Models\ScanJourney;
use App\Models\ScanJourneyStep;
use App\Models\User;
use App\Services\CrawlerRunner;
use App\Services\InteractiveJourneyQueueSafety;
use App\Services\JourneyExecution;
use App\Services\ScanPageDispatcher;
use Illuminate\Queue\Jobs\FakeJob;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Queue;

// ─── Helpers ────────────────────────────────────────────────────────────────

/**
 * Configure a fake Process that returns the given page results as JSON.
 *
 * @param  array<int, array{url: string, violations: array<int, mixed>}>  $pages
 * @param  array<int, string>  $pdfs
 */
function fakeCrawler(array $pages = [], array $pdfs = []): void
{
    Process::fake(['*' => Process::result(json_encode(['pages' => $pages, 'pdfs' => $pdfs]))]);
}

/**
 * Build a minimal axe-core violation for use in crawler output fixtures.
 *
 * @param  array<int, array{target: list<string>, html?: string, failureSummary?: string}>  $nodes
 * @return array{id: string, impact: string, nodes: list<mixed>}
 */
function crawlerViolation(string $id = 'color-contrast', string $impact = 'serious', array $nodes = []): array
{
    return [
        'id' => $id,
        'impact' => $impact,
        'nodes' => empty($nodes) ? [['target' => ['#el'], 'failureSummary' => 'Fix this.']] : $nodes,
    ];
}

/**
 * Build a minimal axe-core page result for use in crawler output fixtures.
 *
 * @param  array<int, mixed>  $violations
 * @return array{url: string, violations: array<int, mixed>}
 */
function crawlerPage(string $url = 'https://example.com/', array $violations = []): array
{
    return ['url' => $url, 'violations' => $violations];
}

/**
 * @return array{ScanJourney, ScanJourneyStep, ScanJourneyStep}
 */
function interactiveJourneyFor(Scan $scan): array
{
    config(['crawler.journey_actions_enabled' => true]);
    $journey = ScanJourney::factory()->create([
        'agency_id' => $scan->agency_id,
        'organization_id' => $scan->organization_id,
        'property_id' => $scan->property_id,
        'actions_acknowledged_at' => now(),
    ]);
    $visit = ScanJourneyStep::factory()->create([
        'scan_journey_id' => $journey->id,
        'position' => 0,
        'label' => 'Visit form',
        'action' => ScanJourneyAction::Visit,
        'url' => 'https://example.com/form',
        'audit_after' => false,
    ]);
    $fill = ScanJourneyStep::factory()->create([
        'scan_journey_id' => $journey->id,
        'position' => 1,
        'label' => 'Fill form',
        'action' => ScanJourneyAction::Fill,
        'url' => null,
        'selector' => '#customer',
        'value' => 'private-test-action-value',
        'is_sensitive' => true,
        'audit_after' => true,
    ]);
    $snapshot = DB::transaction(fn () => app(JourneyExecution::class)->lockForProperty($scan->property, $journey->id));
    $scan->update([
        'scan_journey_id' => $journey->id,
        'scan_config' => [
            'journey_has_actions' => true,
            'journey_fingerprint' => $snapshot['fingerprint'],
            'exclude_patterns' => ['/private'],
        ],
    ]);

    return [$journey, $visit, $fill];
}

// ─── Setup ───────────────────────────────────────────────────────────────────

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->create(['base_url' => 'https://example.com']);

    $user = User::factory()->create(['agency_id' => $this->agency->id]);
    $this->actingAs($user);

    $this->scan = Scan::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->create();

    // Disable Lighthouse so only axe jobs run — keeps tests focused on the crawl pipeline
    config(['lighthouse.enabled' => false]);
    config(['queue.default' => 'sync']);
});

// ─── Queue dispatching ────────────────────────────────────────────────────────

it('can be dispatched to the queue', function (): void {
    Queue::fake();

    RunScanJob::dispatch($this->scan);

    Queue::assertPushed(RunScanJob::class, fn ($job) => $job->scan->is($this->scan));
});

// ─── Scan state transitions ───────────────────────────────────────────────────

it('records started_at when the crawl begins', function (): void {
    fakeCrawler();

    (new RunScanJob($this->scan))->handle(new ScanDomain, app(ScanPageDispatcher::class), app(CrawlerRunner::class));

    expect($this->scan->fresh()->started_at)->not->toBeNull();
});

it('transitions the scan to completed after a successful crawl', function (): void {
    fakeCrawler([crawlerPage()]);

    (new RunScanJob($this->scan))->handle(new ScanDomain, app(ScanPageDispatcher::class), app(CrawlerRunner::class));

    expect($this->scan->fresh()->status)->toBe(ScanStatus::Completed);
});

it('sets pages_scanned to the number of pages in the crawler output', function (): void {
    fakeCrawler([
        crawlerPage('https://example.com/'),
        crawlerPage('https://example.com/about'),
        crawlerPage('https://example.com/contact'),
    ]);

    (new RunScanJob($this->scan))->handle(new ScanDomain, app(ScanPageDispatcher::class), app(CrawlerRunner::class));

    expect($this->scan->fresh()->pages_scanned)->toBe(3);
});

it('sets total_violations to the sum of violations across all pages', function (): void {
    fakeCrawler([
        crawlerPage('https://example.com/', [
            crawlerViolation('image-alt', 'critical', [['target' => ['#a']], ['target' => ['#b']]]),
        ]),
        crawlerPage('https://example.com/about', [
            crawlerViolation('color-contrast', 'serious', [['target' => ['#c']]]),
        ]),
    ]);

    (new RunScanJob($this->scan))->handle(new ScanDomain, app(ScanPageDispatcher::class), app(CrawlerRunner::class));

    // 2 nodes on page 1 + 1 node on page 2 = 3 total violation findings
    expect($this->scan->fresh()->total_violations)->toBe(3);
});

it('completes without findings when the crawler returns no violations', function (): void {
    fakeCrawler([crawlerPage('https://example.com/')]);

    (new RunScanJob($this->scan))->handle(new ScanDomain, app(ScanPageDispatcher::class), app(CrawlerRunner::class));

    expect($this->scan->fresh()->status)->toBe(ScanStatus::Completed)
        ->and(Finding::query()->count())->toBe(0);
});

// ─── Crawler invocation ───────────────────────────────────────────────────────

it('invokes the crawler with the property base_url', function (): void {
    fakeCrawler();

    (new RunScanJob($this->scan))->handle(new ScanDomain, app(ScanPageDispatcher::class), app(CrawlerRunner::class));

    Process::assertRan(fn ($process) => str_contains(implode(' ', (array) $process->command), 'https://example.com'));
});

it('continues to scan URL-only journeys in order', function (): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    ScanJourneyStep::factory()->create(['scan_journey_id' => $journey->id, 'position' => 1, 'url' => 'https://example.com/second']);
    ScanJourneyStep::factory()->create(['scan_journey_id' => $journey->id, 'position' => 0, 'url' => 'https://example.com/first']);
    $this->scan->update(['scan_journey_id' => $journey->id]);
    fakeCrawler();

    (new RunScanJob($this->scan))->handle(new ScanDomain, app(ScanPageDispatcher::class), app(CrawlerRunner::class));

    Process::assertRan(fn ($process): bool => array_slice($process->command, 5) === [
        '--urls', 'https://example.com/first',
        '--urls', 'https://example.com/second',
    ]);
});

it('fails rather than running unapproved action journeys as URL-only scans', function (): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    ScanJourneyStep::factory()->create([
        'scan_journey_id' => $journey->id,
        'action' => ScanJourneyAction::Fill,
        'url' => null,
        'selector' => '#password',
        'value' => 'private-test-action-value',
        'is_sensitive' => true,
    ]);
    $this->scan->update(['scan_journey_id' => $journey->id]);
    Process::fake();

    expect(fn () => (new RunScanJob($this->scan))->handle(
        new ScanDomain,
        app(ScanPageDispatcher::class),
        app(CrawlerRunner::class),
    ))->toThrow(ScanProcessException::class, 'The journey changed or was not approved');

    expect($this->scan->fresh()->status)->toBe(ScanStatus::Failed)
        ->and($this->scan->fresh()->error_message)->not->toContain('private-test-action-value');
    Process::assertNothingRan();
});

it('runs an approved interactive journey once with per-state results and private stdin', function (): void {
    [, , $fill] = interactiveJourneyFor($this->scan);
    fakeCrawler([[
        'url' => 'https://example.com/form',
        'violations' => [],
        'visibleText' => 'private-test-action-value',
        'journeyStep' => ['key' => $fill->uuid, 'position' => 1, 'label' => 'Fill form'],
    ]]);

    $job = new RunScanJob($this->scan->fresh());
    expect($job->tries)->toBe(1)->and($job->failOnTimeout)->toBeTrue();
    $job->handle(new ScanDomain, app(ScanPageDispatcher::class), app(CrawlerRunner::class));

    Process::assertRan(function ($process): bool {
        $input = json_decode($process->input, true);

        return in_array('--journey-stdin', $process->command, true)
            && in_array('/private', $process->command, true)
            && ! str_contains(implode(' ', $process->command), 'private-test-action-value')
            && $input['steps'][1]['value'] === 'private-test-action-value';
    });
    expect($this->scan->fresh()->status)->toBe(ScanStatus::Completed)
        ->and($this->scan->scanPages()->sole()->journey_step_key)->toBe($fill->uuid)
        ->and($this->scan->scanPages()->sole()->visible_text)->toBe('[REDACTED]');

    $job->handle(new ScanDomain, app(ScanPageDispatcher::class), app(CrawlerRunner::class));
    Process::assertRanTimes(fn ($process): bool => in_array('--journey-stdin', $process->command, true), 1);
});

it('runs and safely fails synchronous interactive scans through the real crawler', function (): void {
    $server = Process::timeout(120)->start(['node', '-e', <<<'JS'
        const http = require('node:http');
        const html = `<!doctype html><html lang="en"><head><title>Journey</title></head>
        <body><main><h1>Journey</h1><form id="form">
        <label for="customer">Customer</label><input id="customer">
        <button type="submit">Continue</button></form><p id="result"></p></main>
        <script>document.querySelector('#form').addEventListener('submit', (event) => {
            event.preventDefault();
            document.querySelector('#result').textContent =
                'STATE_PRESERVED ' + document.querySelector('#customer').value;
        });</script></body></html>`;
        const server = http.createServer((request, response) => {
            response.writeHead(200, { 'content-type': 'text/html' });
            response.end(html);
        });
        server.listen(0, '127.0.0.1', () => console.log(server.address().port));
        JS]);

    try {
        $server->waitUntil(fn (string $type, string $output): bool => $type === 'out' && str_contains($output, "\n"));
        $port = trim($server->output());
        expect($port)->toMatch('/^\d+$/');
        $baseUrl = "http://127.0.0.1:{$port}";
        $this->property->update(['base_url' => $baseUrl]);
        config(['crawler.journey_actions_enabled' => true]);
        $journey = ScanJourney::factory()->create([
            'agency_id' => $this->agency->id,
            'organization_id' => $this->organization->id,
            'property_id' => $this->property->id,
            'actions_acknowledged_at' => now(),
        ]);
        ScanJourneyStep::factory()->create([
            'scan_journey_id' => $journey->id,
            'position' => 0,
            'action' => ScanJourneyAction::Visit,
            'url' => $baseUrl.'/form',
            'audit_after' => false,
        ]);
        $fill = ScanJourneyStep::factory()->create([
            'scan_journey_id' => $journey->id,
            'position' => 1,
            'action' => ScanJourneyAction::Fill,
            'url' => null,
            'selector' => '#customer',
            'value' => 'private-real-journey-value',
            'is_sensitive' => true,
            'audit_after' => false,
        ]);
        $submit = ScanJourneyStep::factory()->create([
            'scan_journey_id' => $journey->id,
            'position' => 2,
            'action' => ScanJourneyAction::Submit,
            'url' => null,
            'selector' => '#form',
            'audit_after' => true,
        ]);

        $scan = app(QueueScan::class)->handle($this->property->fresh(), journeyId: $journey->id, actionsAcknowledged: true);
        $page = $scan->scanPages()->sole();

        expect($scan->fresh()->status)->toBe(ScanStatus::Completed)
            ->and($page->journey_step_key)->toBe($submit->uuid)
            ->and($page->visible_text)->toContain('STATE_PRESERVED')
            ->not->toContain('private-real-journey-value');

        $fill->update(['selector' => '#missing', 'timeout_ms' => 1000]);
        expect(fn () => app(QueueScan::class)->handle($this->property->fresh(), journeyId: $journey->id, actionsAcknowledged: true))
            ->toThrow(ScanProcessException::class, 'was not retried');
        $failedScan = Scan::withoutGlobalScopes()
            ->where('scan_journey_id', $journey->id)
            ->whereKeyNot($scan->id)
            ->sole();
        expect($failedScan->status)->toBe(ScanStatus::Failed)
            ->and($failedScan->error_message)->not->toContain('private-real-journey-value')
            ->and($failedScan->scanPages()->count())->toBe(0);
    } finally {
        $server->stop(1);
    }
});

it('keeps interactive execution disabled until the rollout is enabled', function (): void {
    interactiveJourneyFor($this->scan);
    config(['crawler.journey_actions_enabled' => false]);
    Process::fake();

    expect(fn () => (new RunScanJob($this->scan->fresh()))->handle(
        new ScanDomain,
        app(ScanPageDispatcher::class),
        app(CrawlerRunner::class),
    ))->toThrow(ScanProcessException::class, 'was not retried');
    Process::assertNothingRan();
});

it('validates retry timing and rejects unsupported queues for interactive actions', function (): void {
    config([
        'crawler.journey_actions_enabled' => true,
        'queue.default' => 'database',
        'queue.connections.database.retry_after' => 719,
    ]);
    $safety = app(InteractiveJourneyQueueSafety::class);
    expect(fn () => $safety->validate())->toThrow(UnsafeInteractiveQueue::class, 'at least 720');
    config(['queue.connections.database.retry_after' => 720]);
    $safety->validate();

    config(['queue.default' => 'sqs']);
    expect(fn () => $safety->validate())->toThrow(UnsafeInteractiveQueue::class, 'supported');
});

it('rechecks the actual worker connection before running a queued interactive scan', function (): void {
    interactiveJourneyFor($this->scan);
    config([
        'queue.default' => 'sync',
        'queue.connections.database.retry_after' => 719,
    ]);
    Process::fake();
    $job = (new RunScanJob($this->scan->fresh()))->setJob(new class extends FakeJob
    {
        public function getConnectionName(): string
        {
            return 'database';
        }
    });

    expect(fn () => $job->handle(new ScanDomain, app(ScanPageDispatcher::class), app(CrawlerRunner::class)))
        ->toThrow(ScanProcessException::class, 'was not retried');
    $job->assertFailed();
    expect($this->scan->fresh()->status)->toBe(ScanStatus::Failed);
    Process::assertNothingRan();
});

it('requires asynchronous signals in addition to an active worker handler', function (): void {
    if (! extension_loaded('pcntl') || ! function_exists('pcntl_signal_get_handler') || ! function_exists('pcntl_async_signals')) {
        $this->markTestSkipped('The PCNTL extension is required.');
    }

    config([
        'crawler.journey_actions_enabled' => true,
        'queue.default' => 'database',
        'queue.connections.database.retry_after' => 720,
    ]);
    $previousHandler = pcntl_signal_get_handler(SIGALRM);
    $previousAsync = pcntl_async_signals();

    try {
        pcntl_signal(SIGALRM, static function (): void {});
        pcntl_async_signals(true);
        $safety = app(InteractiveJourneyQueueSafety::class);
        $safety->validate(worker: true);

        pcntl_async_signals(false);
        expect(fn () => $safety->validate(worker: true))->toThrow(UnsafeInteractiveQueue::class, 'timeout handler');
    } finally {
        pcntl_signal(SIGALRM, $previousHandler);
        pcntl_async_signals($previousAsync);
    }
});

it('does not execute actions without a worker timeout handler', function (): void {
    interactiveJourneyFor($this->scan);
    config([
        'queue.default' => 'database',
        'queue.connections.database.retry_after' => 720,
    ]);
    Process::fake();
    $job = (new RunScanJob($this->scan->fresh()))->withFakeQueueInteractions();
    $previousHandler = extension_loaded('pcntl') ? pcntl_signal_get_handler(SIGALRM) : null;

    try {
        if (extension_loaded('pcntl')) {
            pcntl_signal(SIGALRM, SIG_DFL);
        }
        expect(fn () => $job->handle(new ScanDomain, app(ScanPageDispatcher::class), app(CrawlerRunner::class)))
            ->toThrow(ScanProcessException::class, 'was not retried');
    } finally {
        if (extension_loaded('pcntl')) {
            pcntl_signal(SIGALRM, $previousHandler);
        }
    }

    expect($this->scan->fresh()->status)->toBe(ScanStatus::Failed);
    Process::assertNothingRan();
});

it('fails changed interactive journeys before invoking the crawler', function (): void {
    [, , $fill] = interactiveJourneyFor($this->scan);
    $fill->update(['selector' => '#changed']);
    Process::fake();
    $job = (new RunScanJob($this->scan->fresh()))->withFakeQueueInteractions();

    expect(fn () => $job->handle(new ScanDomain, app(ScanPageDispatcher::class), app(CrawlerRunner::class)))
        ->toThrow(ScanProcessException::class, 'was not retried');
    $job->assertFailed();
    expect($this->scan->fresh()->status)->toBe(ScanStatus::Failed);
    Process::assertNothingRan();
});

it('does not retry interactive actions after a worker retry or timeout', function (): void {
    interactiveJourneyFor($this->scan);
    Process::fake();
    $job = (new RunScanJob($this->scan->fresh()))->withFakeQueueInteractions();
    $job->job->attempts = 2;
    $job->handle(new ScanDomain, app(ScanPageDispatcher::class), app(CrawlerRunner::class));
    $job->assertFailed();
    expect($this->scan->fresh()->status)->toBe(ScanStatus::Failed)
        ->and($this->scan->fresh()->error_message)->toContain('was not retried');
    Process::assertNothingRan();

    $this->scan->update(['status' => ScanStatus::Running, 'error_message' => null]);
    $job->failed(new RuntimeException('private-test-action-value'));
    expect($this->scan->fresh()->error_message)->not->toContain('private-test-action-value')
        ->toContain('was not retried');
});

it('does not start a second worker while an interactive scan is already running', function (): void {
    interactiveJourneyFor($this->scan);
    $this->scan->update(['status' => ScanStatus::Running, 'started_at' => now()]);
    Process::fake();

    (new RunScanJob($this->scan->fresh()))->handle(new ScanDomain, app(ScanPageDispatcher::class), app(CrawlerRunner::class));

    expect($this->scan->fresh()->status)->toBe(ScanStatus::Running);
    Process::assertNothingRan();
});

it('does not turn a deleted queued journey into a full-site scan', function (): void {
    [$journey] = interactiveJourneyFor($this->scan);
    $journey->delete();
    Process::fake();

    expect(fn () => (new RunScanJob($this->scan->fresh()))->handle(
        new ScanDomain,
        app(ScanPageDispatcher::class),
        app(CrawlerRunner::class),
    ))->toThrow(ScanProcessException::class, 'was not retried');
    expect($this->scan->fresh()->status)->toBe(ScanStatus::Failed);
    Process::assertNothingRan();
});

it('does not replay interactive actions after result dispatch fails', function (): void {
    [, , $fill] = interactiveJourneyFor($this->scan);
    fakeCrawler([[
        'url' => 'https://example.com/form',
        'violations' => [],
        'journeyStep' => ['key' => $fill->uuid, 'position' => 1, 'label' => 'Fill form'],
    ]]);
    $dispatcher = Mockery::mock(ScanPageDispatcher::class);
    $dispatcher->shouldReceive('dispatch')->once()->andThrow(new RuntimeException('private-test-action-value'));
    $job = (new RunScanJob($this->scan->fresh()))->withFakeQueueInteractions();

    expect(fn () => $job->handle(new ScanDomain, $dispatcher, app(CrawlerRunner::class)))
        ->toThrow(ScanProcessException::class, 'was not retried');
    $job->assertFailed();
    expect($this->scan->fresh()->status)->toBe(ScanStatus::Failed)
        ->and($this->scan->fresh()->error_message)->not->toContain('private-test-action-value');

    $job->handle(new ScanDomain, $dispatcher, app(CrawlerRunner::class));
    Process::assertRanTimes(fn ($process): bool => in_array('--journey-stdin', $process->command, true), 1);
});

it('fails incomplete interactive output rather than reporting a successful scan', function (): void {
    interactiveJourneyFor($this->scan);
    fakeCrawler();

    expect(fn () => (new RunScanJob($this->scan->fresh()))->handle(
        new ScanDomain,
        app(ScanPageDispatcher::class),
        app(CrawlerRunner::class),
    ))->toThrow(ScanProcessException::class, 'was not retried');
    expect($this->scan->fresh()->status)->toBe(ScanStatus::Failed);
});

it('fails an empty journey instead of crawling the entire property', function (): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    $this->scan->update(['scan_journey_id' => $journey->id]);
    Process::fake();

    expect(fn () => (new RunScanJob($this->scan))->handle(
        new ScanDomain,
        app(ScanPageDispatcher::class),
        app(CrawlerRunner::class),
    ))->toThrow(ScanProcessException::class, 'The selected journey has no steps.');

    expect($this->scan->fresh()->status)->toBe(ScanStatus::Failed);
    Process::assertNothingRan();
});

it('fails a visit without a URL instead of crawling the entire property', function (): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    ScanJourneyStep::factory()->create(['scan_journey_id' => $journey->id, 'url' => null]);
    $this->scan->update(['scan_journey_id' => $journey->id]);
    Process::fake();

    expect(fn () => (new RunScanJob($this->scan))->handle(
        new ScanDomain,
        app(ScanPageDispatcher::class),
        app(CrawlerRunner::class),
    ))->toThrow(ScanProcessException::class, 'The selected journey contains a step without a URL.');

    expect($this->scan->fresh()->status)->toBe(ScanStatus::Failed);
    Process::assertNothingRan();
});

// ─── Finding persistence ──────────────────────────────────────────────────────

it('persists a finding for every violation node across all pages', function (): void {
    fakeCrawler([
        crawlerPage('https://example.com/', [
            crawlerViolation('image-alt', 'critical', [['target' => ['#logo']], ['target' => ['#banner']]]),
        ]),
        crawlerPage('https://example.com/about', [
            crawlerViolation('color-contrast', 'serious', [['target' => ['#heading']]]),
        ]),
    ]);

    (new RunScanJob($this->scan))->handle(new ScanDomain, app(ScanPageDispatcher::class), app(CrawlerRunner::class));

    expect(Finding::query()->count())->toBe(3);
});

// ─── Process failure handling ─────────────────────────────────────────────────

it('transitions scan to failed when the crawler exits with a non-zero code', function (): void {
    Process::fake(['*' => Process::result(exitCode: 1)]);

    expect(fn () => (new RunScanJob($this->scan))->handle(
        new ScanDomain,
        app(ScanPageDispatcher::class),
        app(CrawlerRunner::class),
    ))->toThrow(ScanProcessException::class);

    expect($this->scan->fresh()->status)->toBe(ScanStatus::Failed);
});

it('transitions scan to failed when the crawler returns invalid json', function (): void {
    Process::fake(['*' => Process::result('not valid json at all')]);

    expect(fn () => (new RunScanJob($this->scan))->handle(
        new ScanDomain,
        app(ScanPageDispatcher::class),
        app(CrawlerRunner::class),
    ))->toThrow(ScanProcessException::class);

    expect($this->scan->fresh()->status)->toBe(ScanStatus::Failed);
});

// ─── Failed hook ─────────────────────────────────────────────────────────────

it('marks the scan as failed via the failed hook when retries are exhausted', function (): void {
    $job = new RunScanJob($this->scan);

    $job->failed(new RuntimeException('Max retries exceeded'));

    expect($this->scan->fresh()->status)->toBe(ScanStatus::Failed);
});

it('stores the error message on the scan when the crawler fails', function (): void {
    Process::fake(['*' => Process::result(exitCode: 1, errorOutput: 'Node process crashed')]);

    expect(fn () => (new RunScanJob($this->scan))->handle(
        new ScanDomain,
        app(ScanPageDispatcher::class),
        app(CrawlerRunner::class),
    ))->toThrow(ScanProcessException::class);

    expect($this->scan->fresh()->error_message)->not->toBeNull();
});

it('stores the error message via the failed hook when retries are exhausted', function (): void {
    $job = new RunScanJob($this->scan);

    $job->failed(new RuntimeException('Max retries exceeded'));

    expect($this->scan->fresh()->error_message)->toBe('Max retries exceeded');
});

it('has afterCommit set to true to prevent race conditions with dispatching transactions', function (): void {
    $job = new RunScanJob($this->scan);

    expect($job->afterCommit)->toBeTrue();
});
