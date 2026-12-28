<?php

use App\Enums\ActivityLogEvent;
use App\Enums\UserRole;
use App\Models\ActivityLog;
use App\Models\Agency;
use App\Models\ApiKey;
use App\Models\User;
use App\Notifications\ApiKeyExpiringSoonNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;

uses(RefreshDatabase::class);

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->admin = User::factory()
        ->withRole(UserRole::AgencyAdmin, agencyId: $this->agency->id)
        ->create(['agency_id' => $this->agency->id]);
});

it('notifies creator and admins for keys expiring within the window', function (): void {
    Notification::fake();

    $creator = User::factory()->create(['agency_id' => $this->agency->id]);

    ApiKey::factory()->create([
        'agency_id' => $this->agency->id,
        'created_by' => $creator->id,
        'expires_at' => now()->addDays(15),
    ]);

    $this->artisan('api-keys:notify-expiring', ['--days' => 30])->assertSuccessful();

    Notification::assertSentTo($creator, ApiKeyExpiringSoonNotification::class);
    Notification::assertSentTo($this->admin, ApiKeyExpiringSoonNotification::class);
});

it('does not notify for already-revoked expiring keys', function (): void {
    Notification::fake();

    ApiKey::factory()->create([
        'agency_id' => $this->agency->id,
        'created_by' => $this->admin->id,
        'expires_at' => now()->addDays(15),
        'revoked_at' => now()->subDay(),
    ]);

    $this->artisan('api-keys:notify-expiring', ['--days' => 30])->assertSuccessful();

    Notification::assertNothingSent();
});

it('does not notify for keys expiring outside the window', function (): void {
    Notification::fake();

    ApiKey::factory()->create([
        'agency_id' => $this->agency->id,
        'created_by' => $this->admin->id,
        'expires_at' => now()->addDays(60),
    ]);

    $this->artisan('api-keys:notify-expiring', ['--days' => 30])->assertSuccessful();

    Notification::assertNothingSent();
});

it('auto-revokes expired keys and logs the event', function (): void {
    $apiKey = ApiKey::factory()->create([
        'agency_id' => $this->agency->id,
        'created_by' => $this->admin->id,
        'expires_at' => now()->subDay(),
    ]);

    $this->artisan('api-keys:revoke-expired')->assertSuccessful();

    $apiKey->refresh();
    expect($apiKey->revoked_at)->not->toBeNull();

    $log = ActivityLog::where('event', 'api_key.revoked')->first();
    expect($log)->not->toBeNull()
        ->and($log->metadata['reason'])->toBe('auto_revoked_expired');
});

it('does not double-revoke already-revoked expired keys', function (): void {
    $revokedAt = now()->subWeek();

    ApiKey::factory()->create([
        'agency_id' => $this->agency->id,
        'created_by' => $this->admin->id,
        'expires_at' => now()->subDay(),
        'revoked_at' => $revokedAt,
    ]);

    $this->artisan('api-keys:revoke-expired')->assertSuccessful();

    // revoked_at should remain unchanged — no new log entry
    expect(ActivityLog::where('event', 'api_key.revoked')->count())->toBe(0);
});

it('permanently deletes a revoked key and retains a deletion audit entry', function (): void {
    $apiKey = ApiKey::factory()->create([
        'agency_id' => $this->agency->id,
        'created_by' => $this->admin->id,
    ]);

    $this->actingAs($this->admin)
        ->delete(route('api-keys.destroy', $apiKey))
        ->assertRedirect(route('api-keys.index'));

    $this->actingAs($this->admin)
        ->delete(route('api-keys.permanently-delete', $apiKey))
        ->assertRedirect(route('api-keys.index'));

    $this->assertDatabaseMissing('api_keys', ['id' => $apiKey->id]);
    $log = ActivityLog::where('event', ActivityLogEvent::ApiKeyDeleted->value)->firstOrFail();
    expect($log->subject_id)->toBe($apiKey->id)
        ->and($log->subject_label)->toBe($apiKey->name)
        ->and($log->metadata['key_prefix'])->toBe($apiKey->key_prefix)
        ->and(ActivityLog::where('event', ActivityLogEvent::ApiKeyRevoked->value)->exists())->toBeTrue();
});

it('does not delete keys that have not been revoked', function (?string $expiry): void {
    $apiKey = ApiKey::factory()->create([
        'agency_id' => $this->agency->id,
        'created_by' => $this->admin->id,
        'expires_at' => $expiry,
    ]);

    $this->actingAs($this->admin)
        ->delete(route('api-keys.permanently-delete', $apiKey))
        ->assertStatus(409);

    $this->assertDatabaseHas('api_keys', ['id' => $apiKey->id]);
    expect(ActivityLog::where('event', ActivityLogEvent::ApiKeyDeleted->value)->exists())->toBeFalse();
})->with([null, '2020-01-01']);

it('does not allow a viewer to delete a revoked key', function (): void {
    $apiKey = ApiKey::factory()->create([
        'agency_id' => $this->agency->id,
        'created_by' => $this->admin->id,
        'revoked_at' => now(),
    ]);
    $viewer = User::factory()
        ->withRole(UserRole::Viewer, agencyId: $this->agency->id)
        ->create(['agency_id' => $this->agency->id]);
    $this->actingAs($viewer)
        ->delete(route('api-keys.permanently-delete', $apiKey))
        ->assertForbidden();

    $this->assertDatabaseHas('api_keys', ['id' => $apiKey->id]);
    expect(ActivityLog::where('event', ActivityLogEvent::ApiKeyDeleted->value)->exists())->toBeFalse();
});

it('does not allow another agency to delete a revoked key', function (): void {
    $apiKey = ApiKey::factory()->create([
        'agency_id' => $this->agency->id,
        'created_by' => $this->admin->id,
        'revoked_at' => now(),
    ]);
    $otherAgency = Agency::factory()->create();
    $otherAdmin = User::factory()
        ->withRole(UserRole::AgencyAdmin, agencyId: $otherAgency->id)
        ->create(['agency_id' => $otherAgency->id]);

    $this->actingAs($otherAdmin)
        ->delete(route('api-keys.permanently-delete', $apiKey))
        ->assertNotFound();

    $this->assertDatabaseHas('api_keys', ['id' => $apiKey->id]);
    expect(ActivityLog::where('event', ActivityLogEvent::ApiKeyDeleted->value)->exists())->toBeFalse();
});
