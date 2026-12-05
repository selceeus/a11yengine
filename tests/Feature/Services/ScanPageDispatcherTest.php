<?php

use App\Enums\ScanPageStatus;
use App\Enums\ScanStatus;
use App\Events\ScanCompleted;
use App\Jobs\RunAxeScanPageJob;
use App\Jobs\RunInteractiveAuditJob;
use App\Jobs\RunKeyboardAuditJob;
use App\Jobs\RunLighthouseScanJob;
use App\Models\Agency;
use App\Models\Finding;
use App\Models\Issue;
use App\Models\Organization;
use App\Models\Property;
use App\Models\Scan;
use App\Models\ScanJourney;
use App\Models\ScanPage;
use App\Models\User;
use App\Services\ScanPageDispatcher;
use Illuminate\Bus\PendingBatch;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;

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

    $this->dispatcher = app(ScanPageDispatcher::class);
    config(['queue.default' => 'sync']);
});

// ─── Immediate complete (no pages) ───────────────────────────────────────────

it('immediately completes the scan with zero counts when no pages are crawled', function (): void {
    $this->dispatcher->dispatch($this->scan, []);

    expect($this->scan->fresh()->status)->toBe(ScanStatus::Completed)
        ->and($this->scan->fresh()->pages_scanned)->toBe(0)
        ->and($this->scan->fresh()->total_violations)->toBe(0);
});

it('does not create any ScanPage stubs when there are no pages', function (): void {
    $this->dispatcher->dispatch($this->scan, []);

    expect(ScanPage::withoutGlobalScopes()->where('scan_id', $this->scan->id)->count())->toBe(0);
});

// ─── Stub creation ───────────────────────────────────────────────────────────

it('creates one ScanPage stub per page before the batch runs', function (): void {
    Bus::fake();
    config(['lighthouse.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => []],
        ['url' => 'https://example.com/about', 'violations' => []],
    ]);

    expect(ScanPage::withoutGlobalScopes()->where('scan_id', $this->scan->id)->count())->toBe(2);
});

it('creates stubs with Pending status and axe_completed=false', function (): void {
    Bus::fake();
    config(['lighthouse.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => []],
    ]);

    $stub = ScanPage::withoutGlobalScopes()->where('scan_id', $this->scan->id)->first();

    expect($stub->status)->toBe(ScanPageStatus::Pending)
        ->and($stub->axe_completed)->toBeFalse()
        ->and($stub->lighthouse_completed)->toBeNull()
        ->and($stub->keyboard_completed)->toBeFalse()
        ->and($stub->interactive_completed)->toBeFalse();
});

it('sets lighthouse_completed=false on stubs when lighthouse is enabled', function (): void {
    Bus::fake();
    config(['lighthouse.enabled' => true]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => []],
    ]);

    $stub = ScanPage::withoutGlobalScopes()->where('scan_id', $this->scan->id)->first();

    expect($stub->lighthouse_completed)->toBeFalse();
});

// ─── Job dispatching ─────────────────────────────────────────────────────────

it('dispatches a RunAxeScanPageJob for every page when lighthouse is disabled', function (): void {
    Bus::fake();
    config(['lighthouse.enabled' => false, 'screen_reader.enabled' => false, 'content.enabled' => false, 'keyboard.enabled' => false, 'interactive.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => []],
        ['url' => 'https://example.com/about', 'violations' => []],
    ]);

    Bus::assertBatched(function (PendingBatch $batch): bool {
        return $batch->jobs->count() === 2
            && $batch->jobs->every(fn ($job) => $job instanceof RunAxeScanPageJob);
    });
});

it('dispatches RunAxeScanPageJob and RunLighthouseScanJob per page when lighthouse is enabled', function (): void {
    Bus::fake();
    config(['lighthouse.enabled' => true]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => []],
        ['url' => 'https://example.com/about', 'violations' => []],
    ]);

    Bus::assertBatched(function (PendingBatch $batch): bool {
        $axeJobs = $batch->jobs->filter(fn ($job) => $job instanceof RunAxeScanPageJob);
        $lighthouseJobs = $batch->jobs->filter(fn ($job) => $job instanceof RunLighthouseScanJob);

        // 2 pages × 2 form factors = 4 Lighthouse jobs
        return $axeJobs->count() === 2 && $lighthouseJobs->count() === 4;
    });
});

it('dispatches both mobile and desktop Lighthouse jobs per page', function (): void {
    Bus::fake();
    config(['lighthouse.enabled' => true]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => []],
    ]);

    Bus::assertBatched(function (PendingBatch $batch): bool {
        $lighthouseJobs = $batch->jobs->filter(fn ($job) => $job instanceof RunLighthouseScanJob);
        $formFactors = $lighthouseJobs->map(fn ($job) => $job->formFactor)->sort()->values()->all();

        return $formFactors === ['desktop', 'mobile'];
    });
});

it('names the batch after the scan id', function (): void {
    Bus::fake();
    config(['lighthouse.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => []],
    ]);

    Bus::assertBatched(fn (PendingBatch $batch) => $batch->name === "scan:{$this->scan->id}");
});

// ─── Scan completion via batch then() ────────────────────────────────────────

it('transitions the scan to Completed after the batch finishes', function (): void {
    config(['lighthouse.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => []],
    ]);

    expect($this->scan->fresh()->status)->toBe(ScanStatus::Completed);
});

it('counts only Scanned pages toward pages_scanned', function (): void {
    config(['lighthouse.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => []],
        ['url' => 'https://example.com/about', 'violations' => []],
    ]);

    expect($this->scan->fresh()->pages_scanned)->toBe(2);
});

it('sums violations_count across all Scanned pages', function (): void {
    config(['lighthouse.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => [
            ['id' => 'image-alt', 'impact' => 'critical', 'nodes' => [
                ['target' => ['#logo'], 'failureSummary' => 'Fix.'],
                ['target' => ['#banner'], 'failureSummary' => 'Fix.'],
            ]],
        ]],
        ['url' => 'https://example.com/about', 'violations' => [
            ['id' => 'color-contrast', 'impact' => 'serious', 'nodes' => [
                ['target' => ['#heading'], 'failureSummary' => 'Fix.'],
            ]],
        ]],
    ]);

    expect($this->scan->fresh()->total_violations)->toBe(3);
});

// ─── Metrics calculation after batch ─────────────────────────────────────────

it('stores scan-level metrics after the batch completes', function (): void {
    config(['lighthouse.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => []],
    ]);

    expect(\App\Models\PropertyRiskSnapshot::withoutGlobalScopes()
        ->where('property_id', $this->property->id)
        ->count()
    )->toBe(1);
});

// ─── Error pages (4xx/5xx) ───────────────────────────────────────────────────

it('creates a Failed ScanPage stub for pages with the error flag set', function (): void {
    Bus::fake();
    config(['lighthouse.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/missing', 'violations' => [], 'error' => true, 'httpStatus' => 404],
    ]);

    $stub = ScanPage::withoutGlobalScopes()->where('scan_id', $this->scan->id)->first();

    expect($stub->status)->toBe(ScanPageStatus::Failed)
        ->and($stub->axe_completed)->toBeTrue();
});

it('does not dispatch jobs for error pages', function (): void {
    Bus::fake();
    config(['lighthouse.enabled' => false, 'screen_reader.enabled' => false, 'content.enabled' => false, 'keyboard.enabled' => false, 'interactive.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/missing', 'violations' => [], 'error' => true, 'httpStatus' => 404],
        ['url' => 'https://example.com/', 'violations' => []],
    ]);

    Bus::assertBatched(function (PendingBatch $batch): bool {
        return $batch->jobs->count() === 1;
    });
});

// ─── pages_discovered ────────────────────────────────────────────────────────

it('sets pages_discovered on the scan to the total number of pages including error pages', function (): void {
    Bus::fake();
    config(['lighthouse.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => []],
        ['url' => 'https://example.com/missing', 'violations' => [], 'error' => true, 'httpStatus' => 404],
        ['url' => 'https://example.com/about', 'violations' => []],
    ]);

    expect($this->scan->fresh()->pages_discovered)->toBe(3);
});

it('preserves separate findings and audit results for journey states at the same URL', function (): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    $this->scan->update(['scan_journey_id' => $journey->id]);
    config([
        'lighthouse.enabled' => true,
        'screen_reader.enabled' => true,
        'content.enabled' => true,
        'keyboard.enabled' => true,
        'interactive.enabled' => true,
    ]);

    $keys = [(string) Str::uuid(), (string) Str::uuid()];
    $violation = fn (string $id): array => [
        'id' => $id,
        'impact' => 'serious',
        'nodes' => [['target' => ['#form'], 'failureSummary' => 'Fix the form.']],
    ];
    $result = fn (int $index): array => [
        'url' => 'https://example.com/form',
        'journeyStep' => ['key' => $keys[$index], 'position' => $index, 'label' => $index === 0 ? 'Before submission' : 'Validation errors'],
        'violations' => [$violation('label')],
        'screenReaderViolations' => [$violation('sr-form')],
        'contentViolations' => [$violation('content-form')],
        'keyboardViolations' => [$violation('keyboard-form')],
        'interactiveViolations' => [$violation('int-form')],
        'visibleText' => "State {$index}",
    ];

    $this->dispatcher->dispatch($this->scan, [$result(0), $result(1)]);

    $pages = ScanPage::query()->where('scan_id', $this->scan->id)->orderBy('journey_step_position')->get();
    $findings = Finding::query()->where('scan_id', $this->scan->id)->get();

    expect($pages)->toHaveCount(2)
        ->and($pages->pluck('journey_step_label')->all())->toBe(['Before submission', 'Validation errors'])
        ->and($pages->pluck('visible_text')->all())->toBe(['State 0', 'State 1'])
        ->and($pages->every(fn (ScanPage $page) => $page->status === ScanPageStatus::Scanned
            && $page->violations_count === 1
            && $page->screen_reader_completed
            && $page->content_completed
            && $page->keyboard_completed
            && $page->interactive_completed
            && $page->lighthouse_completed === null))->toBeTrue()
        ->and($findings)->toHaveCount(10)
        ->and($findings->groupBy('scan_page_id')->map->count()->sortKeys()->all())->toBe([$pages[0]->id => 5, $pages[1]->id => 5])
        ->and($findings->where('rule_key', 'label')->pluck('fingerprint')->unique())->toHaveCount(2)
        ->and($findings->every(fn (Finding $finding) => $finding->computeFingerprint() === $finding->fingerprint))->toBeTrue()
        ->and(Issue::query()->where('rule_key', 'label')->sole()->occurrence_count)->toBe(1)
        ->and($this->scan->fresh()->pages_scanned)->toBe(2)
        ->and($this->scan->fresh()->total_violations)->toBe(2);

    $secondScan = Scan::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->create(['scan_journey_id' => $journey->id]);
    $reordered = [$result(1), $result(0)];
    $reordered[0]['journeyStep']['position'] = 0;
    $reordered[1]['journeyStep']['position'] = 1;
    $reordered[1]['journeyStep']['label'] = 'Renamed step';

    $this->dispatcher->dispatch($secondScan, $reordered);

    $fingerprintsByStep = fn (Scan $scan) => Finding::query()
        ->where('scan_id', $scan->id)
        ->where('rule_key', 'label')
        ->with('scanPage')
        ->get()
        ->mapWithKeys(fn (Finding $finding) => [$finding->scanPage->journey_step_key => $finding->fingerprint])
        ->sortKeys()
        ->all();

    expect($fingerprintsByStep($secondScan))->toBe($fingerprintsByStep($this->scan))
        ->and(Issue::query()->where('rule_key', 'label')->sole()->occurrence_count)->toBe(2);
});

it('keeps failed and successful journey states separate at the same URL', function (): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    $this->scan->update(['scan_journey_id' => $journey->id]);
    config(['lighthouse.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        [
            'url' => 'https://example.com/form',
            'violations' => [],
            'error' => true,
            'journeyStep' => ['key' => (string) Str::uuid(), 'position' => 0, 'label' => 'Failed state'],
        ],
        [
            'url' => 'https://example.com/form',
            'violations' => [],
            'journeyStep' => ['key' => (string) Str::uuid(), 'position' => 1, 'label' => 'Successful state'],
        ],
    ]);

    $pages = ScanPage::query()->where('scan_id', $this->scan->id)->orderBy('journey_step_position')->get();
    expect($pages)->toHaveCount(2)
        ->and($pages[0]->status)->toBe(ScanPageStatus::Failed)
        ->and($pages[1]->status)->toBe(ScanPageStatus::Scanned)
        ->and($this->scan->fresh()->pages_scanned)->toBe(1);
});

it('does not dispatch URL-only Lighthouse audits for captured journey states', function (): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    $this->scan->update(['scan_journey_id' => $journey->id]);
    config(['lighthouse.enabled' => true]);
    Bus::fake();

    $this->dispatcher->dispatch($this->scan, [[
        'url' => 'https://example.com/form',
        'violations' => [],
        'journeyStep' => ['key' => (string) Str::uuid(), 'position' => 0, 'label' => 'Form'],
    ]]);

    Bus::assertBatched(fn (PendingBatch $batch) => $batch->jobs->doesntContain(fn ($job) => $job instanceof RunLighthouseScanJob));
    expect(ScanPage::query()->where('scan_id', $this->scan->id)->sole()->lighthouse_completed)->toBeNull();
});

it('marks intermediate interactive checks as skipped instead of completed', function (): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    $this->scan->update(['scan_journey_id' => $journey->id]);
    config(['interactive.enabled' => true, 'lighthouse.enabled' => false]);
    Bus::fake();

    $this->dispatcher->dispatch($this->scan, [
        [
            'url' => 'https://example.com/form',
            'violations' => [],
            'interactiveSkipped' => true,
            'journeyStep' => ['key' => (string) Str::uuid(), 'position' => 0, 'label' => 'Before submission'],
        ],
        [
            'url' => 'https://example.com/form',
            'violations' => [],
            'journeyStep' => ['key' => (string) Str::uuid(), 'position' => 1, 'label' => 'After submission'],
        ],
    ]);

    Bus::assertBatched(fn (PendingBatch $batch) => $batch->jobs
        ->filter(fn ($job) => $job instanceof RunInteractiveAuditJob)->count() === 1);
    $pages = ScanPage::query()->where('scan_id', $this->scan->id)->orderBy('journey_step_position')->get();
    expect($pages[0]->interactive_completed)->toBeNull()
        ->and($pages[1]->interactive_completed)->toBeFalse();
});

it('rejects duplicate or incomplete journey state metadata before creating pages', function (): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    $this->scan->update(['scan_journey_id' => $journey->id]);
    $state = [
        'url' => 'https://example.com/form',
        'violations' => [],
        'journeyStep' => ['key' => (string) Str::uuid(), 'position' => 0, 'label' => 'Form'],
    ];

    expect(fn () => $this->dispatcher->dispatch($this->scan, [$state, $state]))
        ->toThrow(UnexpectedValueException::class, 'same journey state');
    expect(fn () => $this->dispatcher->dispatch($this->scan, [$state, ['url' => $state['url'], 'violations' => []]]))
        ->toThrow(UnexpectedValueException::class, 'without its step metadata');
    expect(ScanPage::query()->where('scan_id', $this->scan->id)->count())->toBe(0);
});

// ─── Idempotency guard ───────────────────────────────────────────────────────

it('does not fire ScanCompleted a second time if the then() callback is re-invoked on an already-completed scan', function (): void {
    Event::fake([ScanCompleted::class]);
    config(['lighthouse.enabled' => false]);

    // First dispatch: batch runs synchronously, scan transitions to Completed, ScanCompleted fires once.
    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => []],
    ]);

    Event::assertDispatched(ScanCompleted::class, 1);

    // Simulate the then() callback executing a second time (at-least-once queue delivery).
    // The scan is already Completed, so the guard should bail out without re-firing the event.
    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => []],
    ]);

    Event::assertDispatched(ScanCompleted::class, 1);
});

// ─── Keyboard audit feature flag ─────────────────────────────────────────────

it('dispatches RunKeyboardAuditJob when keyboard is enabled', function (): void {
    Bus::fake();
    config(['lighthouse.enabled' => false, 'screen_reader.enabled' => false, 'content.enabled' => false, 'keyboard.enabled' => true, 'interactive.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => [], 'keyboardViolations' => []],
    ]);

    Bus::assertBatched(function (PendingBatch $batch): bool {
        return $batch->jobs->contains(fn ($job) => $job instanceof RunKeyboardAuditJob);
    });
});

it('does not dispatch RunKeyboardAuditJob when keyboard is disabled', function (): void {
    Bus::fake();
    config(['lighthouse.enabled' => false, 'screen_reader.enabled' => false, 'content.enabled' => false, 'keyboard.enabled' => false, 'interactive.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => [], 'keyboardViolations' => []],
    ]);

    Bus::assertBatched(function (PendingBatch $batch): bool {
        return $batch->jobs->doesntContain(fn ($job) => $job instanceof RunKeyboardAuditJob);
    });
});

it('sets keyboard_completed=null on stub when keyboard is disabled', function (): void {
    Bus::fake();
    config(['keyboard.enabled' => false, 'lighthouse.enabled' => false, 'screen_reader.enabled' => false, 'content.enabled' => false, 'interactive.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => []],
    ]);

    $stub = ScanPage::withoutGlobalScopes()->where('scan_id', $this->scan->id)->first();

    expect($stub->keyboard_completed)->toBeNull();
});

it('sets keyboard_completed=false on stub when keyboard is enabled', function (): void {
    Bus::fake();
    config(['keyboard.enabled' => true, 'lighthouse.enabled' => false, 'screen_reader.enabled' => false, 'content.enabled' => false, 'interactive.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => []],
    ]);

    $stub = ScanPage::withoutGlobalScopes()->where('scan_id', $this->scan->id)->first();

    expect($stub->keyboard_completed)->toBeFalse();
});

// ─── Interactive audit feature flag ──────────────────────────────────────────

it('dispatches RunInteractiveAuditJob when interactive is enabled', function (): void {
    Bus::fake();
    config(['lighthouse.enabled' => false, 'screen_reader.enabled' => false, 'content.enabled' => false, 'keyboard.enabled' => false, 'interactive.enabled' => true]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => [], 'interactiveViolations' => []],
    ]);

    Bus::assertBatched(function (PendingBatch $batch): bool {
        return $batch->jobs->contains(fn ($job) => $job instanceof RunInteractiveAuditJob);
    });
});

it('does not dispatch RunInteractiveAuditJob when interactive is disabled', function (): void {
    Bus::fake();
    config(['lighthouse.enabled' => false, 'screen_reader.enabled' => false, 'content.enabled' => false, 'keyboard.enabled' => false, 'interactive.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => [], 'interactiveViolations' => []],
    ]);

    Bus::assertBatched(function (PendingBatch $batch): bool {
        return $batch->jobs->doesntContain(fn ($job) => $job instanceof RunInteractiveAuditJob);
    });
});

it('sets interactive_completed=null on stub when interactive is disabled', function (): void {
    Bus::fake();
    config(['interactive.enabled' => false, 'lighthouse.enabled' => false, 'screen_reader.enabled' => false, 'content.enabled' => false, 'keyboard.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => []],
    ]);

    $stub = ScanPage::withoutGlobalScopes()->where('scan_id', $this->scan->id)->first();

    expect($stub->interactive_completed)->toBeNull();
});

it('sets interactive_completed=false on stub when interactive is enabled', function (): void {
    Bus::fake();
    config(['interactive.enabled' => true, 'lighthouse.enabled' => false, 'screen_reader.enabled' => false, 'content.enabled' => false, 'keyboard.enabled' => false]);

    $this->dispatcher->dispatch($this->scan, [
        ['url' => 'https://example.com/', 'violations' => []],
    ]);

    $stub = ScanPage::withoutGlobalScopes()->where('scan_id', $this->scan->id)->first();

    expect($stub->interactive_completed)->toBeFalse();
});
