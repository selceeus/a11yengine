<?php

use App\Enums\ActivityLogEvent;
use App\Enums\ScanJourneyAction;
use App\Jobs\RunScanJob;
use App\Models\ActivityLog;
use App\Models\Agency;
use App\Models\Organization;
use App\Models\Property;
use App\Models\Scan;
use App\Models\ScanJourney;
use App\Models\ScanJourneyStep;
use App\Models\ScheduledScan;
use App\Services\JourneyExecution;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;

uses(Illuminate\Foundation\Testing\RefreshDatabase::class);

beforeEach(function (): void {
    Queue::fake();
    $this->agency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
    ]);
});

it('does nothing when no scans are due', function (): void {
    ScheduledScan::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'next_run_at' => now()->addHour(),
    ]);

    $this->artisan('scans:run-scheduled')->assertSuccessful();

    Queue::assertNothingPushed();
});

it('dispatches RunScanJob for each due schedule', function (): void {
    ScheduledScan::factory()->due()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'scan_config' => [
            'max_pages' => 25,
            'discover_sitemap' => false,
        ],
    ]);

    $this->artisan('scans:run-scheduled')->assertSuccessful();

    Queue::assertPushed(RunScanJob::class, 1);
    $scanConfig = Scan::where('property_id', $this->property->id)->firstOrFail()->scan_config;
    expect($scanConfig['wcag_version'])->toBe('wcag22')
        ->and($scanConfig['max_pages'])->toBe(25)
        ->and($scanConfig['discover_sitemap'])->toBeFalse();

    $activity = ActivityLog::where('event', ActivityLogEvent::ScanStarted)->firstOrFail();
    expect($activity->actor_type)->toBe('system')
        ->and($activity->metadata)->toBe(['source' => 'scheduled_scan']);
});

it('deactivates a one-time schedule after running', function (): void {
    $schedule = ScheduledScan::factory()->once()->due()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);

    $this->artisan('scans:run-scheduled')->assertSuccessful();

    expect($schedule->fresh()->is_active)->toBeFalse()
        ->and($schedule->fresh()->last_run_at)->not->toBeNull();
});

it('updates next_run_at for a recurring schedule', function (): void {
    Carbon::setTestNow('2025-06-01 10:00:00');

    $schedule = ScheduledScan::factory()->due()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'type' => 'recurring',
        'frequency' => 'weekly',
        'run_day_of_week' => 0,
    ]);

    $this->artisan('scans:run-scheduled')->assertSuccessful();

    $refreshed = $schedule->fresh();

    expect($refreshed->is_active)->toBeTrue()
        ->and($refreshed->last_run_at->toDateString())->toBe('2025-06-01')
        ->and($refreshed->next_run_at->toDateString())->toBe('2025-06-08');

    Carbon::setTestNow();
});

it('does not dispatch for inactive schedules', function (): void {
    ScheduledScan::factory()->due()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'is_active' => false,
    ]);

    $this->artisan('scans:run-scheduled')->assertSuccessful();

    Queue::assertNothingPushed();
});

it('queues an approved scheduled journey only once when it is due', function (): void {
    config(['crawler.journey_actions_enabled' => true]);
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'actions_acknowledged_at' => now(),
    ]);
    ScanJourneyStep::factory()->create([
        'scan_journey_id' => $journey->id,
        'action' => ScanJourneyAction::Click,
        'url' => null,
        'selector' => '#continue',
    ]);
    $snapshot = DB::transaction(fn () => app(JourneyExecution::class)->lockForProperty($this->property, $journey->id));
    ScheduledScan::factory()->due()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'scan_journey_id' => $journey->id,
        'journey_fingerprint' => $snapshot['fingerprint'],
    ]);

    $this->artisan('scans:run-scheduled')->assertSuccessful();
    $this->artisan('scans:run-scheduled')->assertSuccessful();

    Queue::assertPushed(RunScanJob::class, 1);
    expect(Scan::query()->sole()->scan_journey_id)->toBe($journey->id);
});

it('pauses an interactive schedule when actions are disabled or its queue becomes unsafe', function (bool $enabled, int $retryAfter, string $reason): void {
    config([
        'crawler.journey_actions_enabled' => $enabled,
        'queue.default' => 'database',
        'queue.connections.database.retry_after' => $retryAfter,
    ]);
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'actions_acknowledged_at' => now(),
    ]);
    ScanJourneyStep::factory()->create([
        'scan_journey_id' => $journey->id,
        'action' => ScanJourneyAction::Click,
        'url' => null,
        'selector' => '#continue',
    ]);
    $snapshot = DB::transaction(fn () => app(JourneyExecution::class)->lockForProperty($this->property, $journey->id));
    $schedule = ScheduledScan::factory()->due()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'scan_journey_id' => $journey->id,
        'journey_fingerprint' => $snapshot['fingerprint'],
    ]);

    $this->artisan('scans:run-scheduled')->expectsOutputToContain($reason)->assertSuccessful();
    expect($schedule->fresh()->is_active)->toBeFalse()
        ->and($schedule->fresh()->pause_reason)->toContain($reason)
        ->and(Scan::query()->count())->toBe(0);
    Queue::assertNothingPushed();
})->with([
    'disabled' => [false, 720, 'disabled'],
    'unsafe retry' => [true, 90, 'retry_after'],
]);

it('pauses changed or deleted journey schedules instead of running them', function (bool $deleteJourney): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'actions_acknowledged_at' => now(),
    ]);
    $step = ScanJourneyStep::factory()->create([
        'scan_journey_id' => $journey->id,
        'action' => ScanJourneyAction::Click,
        'url' => null,
        'selector' => '#continue',
    ]);
    $snapshot = DB::transaction(fn () => app(JourneyExecution::class)->lockForProperty($this->property, $journey->id));
    $schedule = ScheduledScan::factory()->due()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'scan_journey_id' => $journey->id,
        'journey_fingerprint' => $snapshot['fingerprint'],
    ]);

    if ($deleteJourney) {
        $journey->delete();
    } else {
        $step->update(['selector' => '#changed']);
    }

    $this->artisan('scans:run-scheduled')->assertSuccessful();
    expect($schedule->fresh()->is_active)->toBeFalse()
        ->and($schedule->fresh()->pause_reason)->toContain('re-acknowledge');
    Queue::assertNothingPushed();
})->with([false, true]);
