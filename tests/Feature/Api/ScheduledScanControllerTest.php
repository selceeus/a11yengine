<?php

use App\Enums\ActivityLogEvent;
use App\Enums\ScanJourneyAction;
use App\Enums\UserRole;
use App\Models\ActivityLog;
use App\Models\Agency;
use App\Models\Organization;
use App\Models\Property;
use App\Models\ScanJourney;
use App\Models\ScanJourneyStep;
use App\Models\ScheduledScan;
use App\Models\User;
use Illuminate\Support\Carbon;

uses(Illuminate\Foundation\Testing\RefreshDatabase::class);

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
    ]);
    $this->actor = User::factory()
        ->withRole(UserRole::Editor, $this->agency->id)
        ->create(['agency_id' => $this->agency->id]);
});

// ── Authentication ─────────────────────────────────────────────────────────────

it('rejects unauthenticated store', function (): void {
    $this->postJson(route('api.properties.scheduled-scan.store', $this->property))
        ->assertUnauthorized();
});

// ── store – recurring ──────────────────────────────────────────────────────────

it('creates a recurring scheduled scan', function (): void {
    Carbon::setTestNow('2025-01-01 12:00:00');

    $this->actingAs($this->actor)
        ->postJson(route('api.properties.scheduled-scan.store', $this->property), [
            'type' => 'recurring',
            'frequency' => 'weekly',
        ])
        ->assertOk()
        ->assertJsonPath('scheduledScan.type', 'recurring')
        ->assertJsonPath('scheduledScan.frequency', 'weekly');

    $this->assertDatabaseHas('scheduled_scans', [
        'property_id' => $this->property->id,
        'type' => 'recurring',
        'frequency' => 'weekly',
        'is_active' => true,
    ]);
    expect(ActivityLog::where('event', ActivityLogEvent::ScheduledScanCreated->value)->exists())->toBeTrue();

    Carbon::setTestNow();
});

it('stores the page limit and sitemap setting for a scheduled scan', function (): void {
    $scanConfig = [
        'max_pages' => 180,
        'discover_sitemap' => false,
    ];

    $this->actingAs($this->actor)
        ->postJson(route('api.properties.scheduled-scan.store', $this->property), [
            'type' => 'recurring',
            'frequency' => 'weekly',
            'scan_config' => $scanConfig,
        ])
        ->assertOk()
        ->assertJsonPath('scheduledScan.scan_config.max_pages', 180)
        ->assertJsonPath('scheduledScan.scan_config.discover_sitemap', false);

    expect(ScheduledScan::query()->sole()->scan_config)->toBe($scanConfig);
});

it('rejects scheduled scan page limits above the crawler maximum', function (): void {
    $this->actingAs($this->actor)
        ->postJson(route('api.properties.scheduled-scan.store', $this->property), [
            'type' => 'recurring',
            'frequency' => 'weekly',
            'scan_config' => [
                'max_pages' => 501,
                'discover_sitemap' => true,
            ],
        ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('scan_config.max_pages');
});

it('creates a one-time scheduled scan', function (): void {
    $scheduledAt = now()->addDay()->format('Y-m-d\TH:i');

    $this->actingAs($this->actor)
        ->postJson(route('api.properties.scheduled-scan.store', $this->property), [
            'type' => 'once',
            'scheduled_at' => $scheduledAt,
        ])
        ->assertOk()
        ->assertJsonPath('scheduledScan.type', 'once')
        ->assertJsonPath('scheduledScan.frequency', null);

    $this->assertDatabaseHas('scheduled_scans', [
        'property_id' => $this->property->id,
        'type' => 'once',
        'frequency' => null,
        'is_active' => true,
    ]);
});

it('replaces an existing active schedule on store (upsert)', function (): void {
    ScheduledScan::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'type' => 'recurring',
        'frequency' => 'daily',
    ]);

    $this->actingAs($this->actor)
        ->postJson(route('api.properties.scheduled-scan.store', $this->property), [
            'type' => 'recurring',
            'frequency' => 'monthly',
        ])
        ->assertOk();

    expect(ScheduledScan::withoutGlobalScopes()->where('property_id', $this->property->id)->where('is_active', true)->count())->toBe(1)
        ->and(ScheduledScan::withoutGlobalScopes()->where('property_id', $this->property->id)->where('is_active', true)->sole()->frequency)->toBe('monthly');
});

it('requires an explicit scan type before replacing an active journey schedule', function (): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    $schedule = ScheduledScan::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'scan_journey_id' => $journey->id,
        'journey_fingerprint' => str_repeat('a', 64),
        'frequency' => 'daily',
    ]);
    $url = route('api.properties.scheduled-scan.store', $this->property);
    $data = ['type' => 'recurring', 'frequency' => 'monthly'];

    $this->actingAs($this->actor)->postJson($url, $data)
        ->assertUnprocessable()
        ->assertJsonValidationErrors('scan_journey_id');
    expect($schedule->fresh()->scan_journey_id)->toBe($journey->id)
        ->and($schedule->fresh()->frequency)->toBe('daily');

    $this->postJson($url, $data + ['scan_journey_id' => null])
        ->assertOk()
        ->assertJsonPath('scheduledScan.scan_journey_id', null)
        ->assertJsonPath('scheduledScan.journey_missing', false);
    expect($schedule->fresh()->journey_fingerprint)->toBeNull()
        ->and($schedule->fresh()->frequency)->toBe('monthly');
});

it('does not resume a paused journey while another schedule is active', function (): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    ScanJourneyStep::factory()->create([
        'scan_journey_id' => $journey->id,
        'position' => 0,
        'action' => ScanJourneyAction::Visit,
        'url' => $this->property->base_url,
    ]);
    $fingerprint = $this->actingAs($this->actor)
        ->getJson(route('api.properties.journeys.index', $this->property))
        ->assertOk()
        ->json('0.fingerprint');
    $paused = ScheduledScan::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'scan_journey_id' => $journey->id,
        'journey_fingerprint' => $fingerprint,
        'is_active' => false,
    ]);
    $active = ScheduledScan::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);

    $this->patchJson(route('api.properties.scheduled-scan.toggle', [$this->property, $paused]))
        ->assertUnprocessable()
        ->assertJsonValidationErrors('schedule');
    $this->putJson(route('api.properties.scheduled-scan.update', [$this->property, $paused]), [
        'type' => 'recurring',
        'frequency' => 'weekly',
        'scan_journey_id' => $journey->id,
        'journey_fingerprint' => $fingerprint,
    ])->assertUnprocessable()->assertJsonValidationErrors('schedule');

    expect($paused->fresh()->is_active)->toBeFalse()
        ->and($active->fresh()->is_active)->toBeTrue();
});

it('requires acknowledgement and pauses a scheduled journey when it changes', function (): void {
    config(['crawler.journey_actions_enabled' => true]);
    $this->property->update(['base_url' => 'https://example.com']);
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'actions_acknowledged_at' => now(),
    ]);
    $visit = ScanJourneyStep::factory()->create([
        'scan_journey_id' => $journey->id,
        'position' => 0,
        'action' => ScanJourneyAction::Visit,
        'url' => 'https://example.com/form',
    ]);
    $fill = ScanJourneyStep::factory()->create([
        'scan_journey_id' => $journey->id,
        'position' => 1,
        'action' => ScanJourneyAction::Fill,
        'url' => null,
        'selector' => '#customer',
        'value' => 'private-scheduled-value',
        'is_sensitive' => true,
    ]);
    $url = route('api.properties.scheduled-scan.store', $this->property);
    $data = ['type' => 'recurring', 'frequency' => 'weekly', 'scan_journey_id' => $journey->id];

    $this->actingAs($this->actor)->postJson($url, $data)
        ->assertUnprocessable()
        ->assertJsonValidationErrors('actions_acknowledged');
    $listing = $this->getJson(route('api.properties.journeys.index', $this->property))
        ->assertOk()
        ->assertJsonPath('0.has_actions', true)
        ->assertJsonPath('0.actions_approved', true)
        ->assertJsonMissingPath('0.steps.1.value')
        ->assertJsonMissingPath('0.steps.1.selector');
    expect($listing->getContent())->not->toContain('private-scheduled-value');

    config(['queue.default' => 'database', 'queue.connections.database.retry_after' => 719]);
    $this->postJson($url, $data + [
        'actions_acknowledged' => true,
        'journey_fingerprint' => $listing->json('0.fingerprint'),
    ])->assertUnprocessable()->assertJsonValidationErrors('scan_journey_id');
    config(['queue.default' => 'sync']);

    $this->postJson($url, $data + [
        'actions_acknowledged' => true,
        'journey_fingerprint' => $listing->json('0.fingerprint'),
    ])->assertOk()->assertJsonPath('scheduledScan.scan_journey_id', $journey->id);
    $schedule = ScheduledScan::query()->sole();
    expect($schedule->journey_fingerprint)->toHaveLength(64);
    $migration = require database_path('migrations/2026_12_05_001116_add_journey_to_scheduled_scans_table.php');
    expect(fn () => $migration->down())->toThrow(RuntimeException::class, 'while journey schedules exist');

    $admin = User::factory()->withRole(UserRole::AgencyAdmin, agencyId: $this->agency->id)
        ->create(['agency_id' => $this->agency->id]);
    $this->actingAs($admin)->patch(route('journeys.update', $journey), [
        'actions_acknowledged' => true,
        'steps' => [
            ['id' => $visit->id, 'action' => 'visit', 'label' => 'Start', 'url' => 'https://example.com/form'],
            ['id' => $fill->id, 'action' => 'fill', 'label' => 'Update customer', 'selector' => '#customer'],
        ],
    ])->assertRedirect();
    expect($schedule->fresh()->is_active)->toBeFalse()
        ->and($schedule->fresh()->pause_reason)->toContain('re-acknowledge');

    $this->actingAs($this->actor)
        ->patchJson(route('api.properties.scheduled-scan.toggle', [$this->property, $schedule]))
        ->assertUnprocessable();
    $updateUrl = route('api.properties.scheduled-scan.update', [$this->property, $schedule]);
    $this->putJson($updateUrl, $data)->assertUnprocessable()->assertJsonValidationErrors('actions_acknowledged');
    $this->putJson($updateUrl, $data + ['actions_acknowledged' => true])->assertOk();
    expect($schedule->fresh()->is_active)->toBeTrue()
        ->and($schedule->fresh()->pause_reason)->toBeNull();
});

it('does not allow property-scoped editors to schedule actions on another property', function (): void {
    $other = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
    ]);
    $editor = User::factory()->withRole(UserRole::Editor, propertyId: $other->id)
        ->create(['agency_id' => $this->agency->id]);

    $this->actingAs($editor)->postJson(route('api.properties.scheduled-scan.store', $this->property), [
        'type' => 'recurring',
        'frequency' => 'weekly',
    ])->assertForbidden();
});

// ── store – validation ─────────────────────────────────────────────────────────

it('rejects an invalid frequency', function (): void {
    $this->actingAs($this->actor)
        ->postJson(route('api.properties.scheduled-scan.store', $this->property), [
            'type' => 'recurring',
            'frequency' => 'hourly',
        ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['frequency']);
});

it('requires scheduled_at for a one-time scan', function (): void {
    $this->actingAs($this->actor)
        ->postJson(route('api.properties.scheduled-scan.store', $this->property), [
            'type' => 'once',
        ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['scheduled_at']);
});

it('rejects a scheduled_at in the past', function (): void {
    $this->actingAs($this->actor)
        ->postJson(route('api.properties.scheduled-scan.store', $this->property), [
            'type' => 'once',
            'scheduled_at' => now()->subHour()->format('Y-m-d\TH:i'),
        ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['scheduled_at']);
});

// ── update ─────────────────────────────────────────────────────────────────────

it('updates an existing scheduled scan', function (): void {
    $schedule = ScheduledScan::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'type' => 'recurring',
        'frequency' => 'daily',
        'scan_config' => [
            'max_pages' => 60,
            'discover_sitemap' => true,
        ],
    ]);

    $this->actingAs($this->actor)
        ->putJson(route('api.properties.scheduled-scan.update', [$this->property, $schedule]), [
            'type' => 'recurring',
            'frequency' => 'monthly',
            'scan_config' => [
                'max_pages' => 90,
                'discover_sitemap' => false,
            ],
        ])
        ->assertOk()
        ->assertJsonPath('scheduledScan.frequency', 'monthly')
        ->assertJsonPath('scheduledScan.scan_config.max_pages', 90)
        ->assertJsonPath('scheduledScan.scan_config.discover_sitemap', false);

    expect($schedule->fresh()->frequency)->toBe('monthly')
        ->and($schedule->fresh()->scan_config)->toBe([
            'max_pages' => 90,
            'discover_sitemap' => false,
        ]);
    expect(ActivityLog::where('event', ActivityLogEvent::ScheduledScanUpdated->value)->exists())->toBeTrue();
});

// ── cross-agency isolation ─────────────────────────────────────────────────────

it('returns 404 when property belongs to a different agency', function (): void {
    $otherProperty = Property::factory()->create();

    $this->actingAs($this->actor)
        ->postJson(route('api.properties.scheduled-scan.store', $otherProperty), [
            'type' => 'recurring',
            'frequency' => 'weekly',
        ])
        ->assertNotFound();
});

// ── destroy ────────────────────────────────────────────────────────────────────

it('rejects unauthenticated destroy', function (): void {
    $schedule = ScheduledScan::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);

    $this->deleteJson(route('api.properties.scheduled-scan.destroy', [$this->property, $schedule]))
        ->assertUnauthorized();
});

it('deletes a schedule on destroy', function (): void {
    $schedule = ScheduledScan::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);

    $this->actingAs($this->actor)
        ->deleteJson(route('api.properties.scheduled-scan.destroy', [$this->property, $schedule]))
        ->assertOk()
        ->assertJsonPath('success', true);

    $this->assertDatabaseMissing('scheduled_scans', ['id' => $schedule->id]);
    expect(ActivityLog::where('event', ActivityLogEvent::ScheduledScanDeleted->value)->exists())->toBeTrue();
});

it('logs when a schedule is paused', function (): void {
    $schedule = ScheduledScan::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'is_active' => true,
    ]);

    $this->actingAs($this->actor)
        ->patchJson(route('api.properties.scheduled-scan.toggle', [$this->property, $schedule]))
        ->assertOk();

    expect($schedule->fresh()->is_active)->toBeFalse()
        ->and(ActivityLog::where('event', ActivityLogEvent::ScheduledScanPaused->value)->exists())->toBeTrue();
});

it('returns 404 when deleting a scheduled scan from another agency', function (): void {
    $otherSchedule = ScheduledScan::factory()->create();

    $this->actingAs($this->actor)
        ->deleteJson("/api/properties/{$otherSchedule->property_id}/scheduled-scan/{$otherSchedule->id}")
        ->assertNotFound();

    $this->assertDatabaseHas('scheduled_scans', ['id' => $otherSchedule->id]);
});

// ── timing fields ─────────────────────────────────────────────────────────────

it('stores run_time and run_day_of_week for weekly schedules', function (): void {
    $this->actingAs($this->actor)
        ->postJson(route('api.properties.scheduled-scan.store', $this->property), [
            'type' => 'recurring',
            'frequency' => 'weekly',
            'run_time' => '14:30',
            'run_day_of_week' => 3,
        ])
        ->assertOk()
        ->assertJsonPath('scheduledScan.run_time', '14:30')
        ->assertJsonPath('scheduledScan.run_day_of_week', 3);

    $this->assertDatabaseHas('scheduled_scans', [
        'property_id' => $this->property->id,
        'run_time' => '14:30',
        'run_day_of_week' => 3,
    ]);
});

it('stores run_time and run_day_of_month for monthly schedules', function (): void {
    $this->actingAs($this->actor)
        ->postJson(route('api.properties.scheduled-scan.store', $this->property), [
            'type' => 'recurring',
            'frequency' => 'monthly',
            'run_time' => '06:00',
            'run_day_of_month' => 15,
        ])
        ->assertOk()
        ->assertJsonPath('scheduledScan.run_time', '06:00')
        ->assertJsonPath('scheduledScan.run_day_of_month', 15);
});

it('rejects an invalid run_time format', function (): void {
    $this->actingAs($this->actor)
        ->postJson(route('api.properties.scheduled-scan.store', $this->property), [
            'type' => 'recurring',
            'frequency' => 'daily',
            'run_time' => '25:00',
        ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['run_time']);
});

it('rejects a run_day_of_month out of range', function (): void {
    $this->actingAs($this->actor)
        ->postJson(route('api.properties.scheduled-scan.store', $this->property), [
            'type' => 'recurring',
            'frequency' => 'monthly',
            'run_day_of_month' => 29,
        ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['run_day_of_month']);
});

it('stores next_run_at in the correct timezone for a recurring scan', function (): void {
    // UTC 14:00 on 2026-03-22 = 09:00 CDT (America/Chicago, UTC-5 in March)
    Carbon::setTestNow('2026-03-22 14:00:00');

    $this->actingAs($this->actor)
        ->postJson(route('api.properties.scheduled-scan.store', $this->property), [
            'type' => 'recurring',
            'frequency' => 'daily',
            'run_time' => '09:00',
            'timezone' => 'America/Chicago',
        ])
        ->assertOk();

    $scan = ScheduledScan::withoutGlobalScopes()
        ->where('property_id', $this->property->id)
        ->first();

    // 09:00 CDT today == 14:00 UTC == now, so next run is tomorrow 09:00 CDT = 14:00 UTC
    expect($scan->next_run_at->toDateString())->toBe('2026-03-23')
        ->and($scan->next_run_at->setTimezone('America/Chicago')->format('H:i'))->toBe('09:00');

    Carbon::setTestNow();
});
