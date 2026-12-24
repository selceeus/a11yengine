<?php

use App\Enums\UserRole;
use App\Jobs\RunScanJob;
use App\Models\Agency;
use App\Models\CommandCenterAction;
use App\Models\Organization;
use App\Models\Property;
use App\Models\Scan;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

beforeEach(function (): void {
    Queue::fake();
    $this->agency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'scan_config' => ['max_pages' => 25],
    ]);
    $this->editor = User::factory()->withRole(UserRole::Editor, propertyId: $this->property->id)
        ->create(['agency_id' => $this->agency->id]);
});

it('requires authorization to review and start a scan', function (): void {
    $viewer = User::factory()->withRole(UserRole::Viewer, propertyId: $this->property->id)
        ->create(['agency_id' => $this->agency->id]);

    $this->actingAs($viewer)
        ->getJson(route('command-center.scans.preview', $this->property))->assertForbidden();
    $this->postJson(route('command-center.scans.store'), [
        'property_id' => $this->property->id,
        'request_key' => (string) Str::uuid(),
        'preview_fingerprint' => str_repeat('a', 64),
    ])->assertForbidden();
    Queue::assertNothingPushed();
});

it('queues the reviewed scan once for repeated requests', function (): void {
    $this->actingAs($this->editor);
    $preview = $this->getJson(route('command-center.scans.preview', $this->property))
        ->assertOk()->assertJsonPath('settings.max_pages', 25)->json();
    $request = [
        'property_id' => $this->property->id,
        'request_key' => (string) Str::uuid(),
        'preview_fingerprint' => $preview['fingerprint'],
    ];

    $first = $this->postJson(route('command-center.scans.store'), $request)
        ->assertAccepted()->assertJsonPath('status', 'pending')->json();
    $this->postJson(route('command-center.scans.store'), $request)
        ->assertOk()->assertJsonPath('id', $first['id']);
    expect(Scan::query()->count())->toBe(1);
    Queue::assertPushed(RunScanJob::class, 1);
});

it('requires a new review if the scan settings change', function (): void {
    $this->actingAs($this->editor);
    $preview = $this->getJson(route('command-center.scans.preview', $this->property))->json();
    $this->property->update(['scan_config' => ['max_pages' => 40]]);

    $this->postJson(route('command-center.scans.store'), [
        'property_id' => $this->property->id,
        'request_key' => (string) Str::uuid(),
        'preview_fingerprint' => $preview['fingerprint'],
    ])->assertConflict();
    Queue::assertNothingPushed();
});

it('rechecks permissions after review', function (): void {
    $this->actingAs($this->editor);
    $preview = $this->getJson(route('command-center.scans.preview', $this->property))->json();
    $this->editor->roles()->delete();

    $this->postJson(route('command-center.scans.store'), [
        'property_id' => $this->property->id,
        'request_key' => (string) Str::uuid(),
        'preview_fingerprint' => $preview['fingerprint'],
    ])->assertForbidden();
    Queue::assertNothingPushed();
});

it('does not repeat an action whose result is unknown', function (): void {
    $this->actingAs($this->editor);
    $preview = $this->getJson(route('command-center.scans.preview', $this->property))->json();
    $key = (string) Str::uuid();
    CommandCenterAction::factory()->create([
        'user_id' => $this->editor->id,
        'property_id' => $this->property->id,
        'request_key' => $key,
        'preview_fingerprint' => $preview['fingerprint'],
    ]);

    $this->postJson(route('command-center.scans.store'), [
        'property_id' => $this->property->id,
        'request_key' => $key,
        'preview_fingerprint' => $preview['fingerprint'],
    ])->assertConflict();
    Queue::assertNothingPushed();
});
