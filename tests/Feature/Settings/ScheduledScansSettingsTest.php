<?php

use App\Models\Agency;
use App\Models\Organization;
use App\Models\Property;
use App\Models\ScheduledScan;
use App\Models\User;

uses(Illuminate\Foundation\Testing\RefreshDatabase::class);

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->create();

    $this->user = User::factory()->create(['agency_id' => $this->agency->id]);
    $this->actingAs($this->user);
});

it('returns the scheduled scans settings page', function (): void {
    $this->get(route('scheduled-scans.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('settings/scheduled-scans'));
});

it('provides property scan defaults for scheduled scan creation', function (): void {
    $this->property->update([
        'scan_config' => [
            'max_pages' => 120,
            'discover_sitemap' => false,
        ],
    ]);

    $this->get(route('scheduled-scans.index'))
        ->assertInertia(fn ($page) => $page
            ->where('properties.0.id', $this->property->id)
            ->where('properties.0.max_pages', 120)
            ->where('properties.0.discover_sitemap', false)
        );
});

it('provides property scan defaults when reviewing a legacy schedule', function (): void {
    $this->property->update([
        'scan_config' => [
            'max_pages' => 75,
            'discover_sitemap' => false,
        ],
    ]);
    $schedule = ScheduledScan::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->create(['scan_config' => null]);

    $this->get(route('scheduled-scans.show', $schedule))
        ->assertInertia(fn ($page) => $page
            ->where('scheduledScan.scan_config', null)
            ->where('scheduledScan.property.scan_config.max_pages', 75)
            ->where('scheduledScan.property.scan_config.discover_sitemap', false)
        );
});

it('passes the agency scheduled scans to the page', function (): void {
    ScheduledScan::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->count(3)
        ->create();

    $this->get(route('scheduled-scans.index'))
        ->assertInertia(fn ($page) => $page->has('scheduledScans', 3));
});

it('does not expose scheduled scans from another agency', function (): void {
    ScheduledScan::factory()->count(2)->create(); // different agency

    $this->get(route('scheduled-scans.index'))
        ->assertInertia(fn ($page) => $page->has('scheduledScans', 0));
});

it('includes property and organization data in each scheduled scan entry', function (): void {
    ScheduledScan::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->create();

    $this->get(route('scheduled-scans.index'))
        ->assertInertia(fn ($page) => $page
            ->has('scheduledScans.0.property')
            ->has('scheduledScans.0.organization')
            ->has('scheduledScans.0.is_active')
            ->has('scheduledScans.0.frequency')
        );
});

it('exposes a paused deleted-journey schedule for review without its fingerprint', function (): void {
    $schedule = ScheduledScan::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->create([
            'scan_journey_id' => null,
            'journey_fingerprint' => str_repeat('a', 64),
            'pause_reason' => 'The journey was deleted.',
            'is_active' => false,
        ]);

    $this->get(route('scheduled-scans.index'))
        ->assertInertia(fn ($page) => $page
            ->where('scheduledScans.0.id', $schedule->id)
            ->where('scheduledScans.0.journey_missing', true)
            ->where('scheduledScans.0.pause_reason', 'The journey was deleted.')
            ->missing('scheduledScans.0.journey_fingerprint')
        );
    $this->get(route('scheduled-scans.show', $schedule))
        ->assertInertia(fn ($page) => $page
            ->where('scheduledScan.journey_missing', true)
            ->where('scheduledScan.is_active', false)
            ->missing('scheduledScan.journey_fingerprint')
        );
});

it('redirects unauthenticated users from the scheduled scans settings page', function (): void {
    $this->post('/logout');

    $this->get(route('scheduled-scans.index'))->assertRedirect(route('login'));
});
