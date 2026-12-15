<?php

use App\Enums\ScanStatus;
use App\Models\Agency;
use App\Models\Organization;
use App\Models\Property;
use App\Models\Scan;
use App\Models\User;
use App\Notifications\ScanFailedNotification;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;

uses(Illuminate\Foundation\Testing\RefreshDatabase::class);

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()->for($this->agency)->for($this->organization)->create();

    $this->user = User::factory()->create(['agency_id' => $this->agency->id]);
    $this->actingAs($this->user);
});

it('marks a scan as failed when it has been running for more than 20 minutes', function (): void {
    $scan = Scan::withoutGlobalScopes()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'status' => ScanStatus::Running,
        'started_at' => Carbon::now()->subMinutes(25),
    ]);

    $this->artisan('scans:expire-stuck')->assertSuccessful();

    expect($scan->fresh()->status)->toBe(ScanStatus::Failed)
        ->and($scan->fresh()->error_message)->toBe('Scan timed out after 20 minutes.');
});

it('does not fail a scan that has been running for less than 20 minutes', function (): void {
    $scan = Scan::withoutGlobalScopes()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'status' => ScanStatus::Running,
        'started_at' => Carbon::now()->subMinutes(10),
    ]);

    $this->artisan('scans:expire-stuck')->assertSuccessful();

    expect($scan->fresh()->status)->toBe(ScanStatus::Running);
});

it('notifies only the scan agency when a stuck scan expires', function (): void {
    config(['queue.default' => 'sync']);

    $scan = Scan::factory()->for($this->agency)->for($this->organization)->for($this->property)->create([
        'status' => ScanStatus::Running,
        'started_at' => now()->subMinutes(25),
    ]);
    $otherUser = User::factory()->create(['agency_id' => Agency::factory()->create()->id]);

    $this->artisan('scans:expire-stuck')->assertSuccessful();
    $this->artisan('scans:expire-stuck')->assertSuccessful();

    $notifications = $this->user->notifications()->where('type', ScanFailedNotification::class)->get();

    expect($notifications)->toHaveCount(1)
        ->and($notifications->first()->data['scan_id'])->toBe($scan->id)
        ->and($notifications->first()->data['error_message'])->toBe('Scan timed out after 20 minutes.')
        ->and($otherUser->notifications()->count())->toBe(0);
});

it('does not expire scans with unfinished page batches or batches that just finished', function (?int $finishedMinutesAgo): void {
    Notification::fake();

    $scan = Scan::factory()->for($this->agency)->for($this->organization)->for($this->property)->create([
        'status' => ScanStatus::Running,
        'started_at' => now()->subHour(),
    ]);

    DB::connection(config('queue.batching.database'))->table(config('queue.batching.table'))->insert([
        'id' => (string) Str::uuid(),
        'name' => "scan:{$scan->id}",
        'total_jobs' => 7,
        'pending_jobs' => $finishedMinutesAgo === null ? 3 : 0,
        'failed_jobs' => 0,
        'failed_job_ids' => '[]',
        'options' => null,
        'created_at' => now()->subHour()->timestamp,
        'finished_at' => $finishedMinutesAgo === null ? null : now()->subMinutes($finishedMinutesAgo)->timestamp,
    ]);

    $this->artisan('scans:expire-stuck')->assertSuccessful();

    expect($scan->fresh()->status)->toBe(ScanStatus::Running);
    Notification::assertNothingSent();
})->with([null, 1]);

it('expires scans whose batches finished more than 20 minutes ago without finalizing', function (): void {
    $scan = Scan::factory()->for($this->agency)->for($this->organization)->for($this->property)->create([
        'status' => ScanStatus::Running,
        'started_at' => now()->subHour(),
    ]);

    DB::connection(config('queue.batching.database'))->table(config('queue.batching.table'))->insert([
        'id' => (string) Str::uuid(),
        'name' => "scan:{$scan->id}",
        'total_jobs' => 1,
        'pending_jobs' => 0,
        'failed_jobs' => 0,
        'failed_job_ids' => '[]',
        'options' => null,
        'created_at' => now()->subHour()->timestamp,
        'finished_at' => now()->subMinutes(21)->timestamp,
    ]);

    $this->artisan('scans:expire-stuck')->assertSuccessful();

    expect($scan->fresh()->status)->toBe(ScanStatus::Failed);
});

it('does not affect scans that are already completed or failed', function (): void {
    $completed = Scan::withoutGlobalScopes()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'status' => ScanStatus::Completed,
        'started_at' => Carbon::now()->subHours(2),
    ]);

    $failed = Scan::withoutGlobalScopes()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'status' => ScanStatus::Failed,
        'started_at' => Carbon::now()->subHours(2),
    ]);

    $this->artisan('scans:expire-stuck')->assertSuccessful();

    expect($completed->fresh()->status)->toBe(ScanStatus::Completed)
        ->and($failed->fresh()->status)->toBe(ScanStatus::Failed);
});

it('exits with success when there are no stuck scans', function (): void {
    $this->artisan('scans:expire-stuck')
        ->assertSuccessful()
        ->expectsOutput('No stuck scans found.');
});
