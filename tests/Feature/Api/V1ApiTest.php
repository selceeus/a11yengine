<?php

use App\Enums\ApiKeyScope;
use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use App\Enums\ScanJourneyAction;
use App\Enums\ScanStatus;
use App\Jobs\RunScanJob;
use App\Models\Agency;
use App\Models\ApiKey;
use App\Models\Audit;
use App\Models\Issue;
use App\Models\Organization;
use App\Models\Property;
use App\Models\Scan;
use App\Models\ScanJourney;
use App\Models\ScanJourneyStep;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;

uses(RefreshDatabase::class);

function createV1ApiKey(Agency $agency, array $scopes): array
{
    $user = User::factory()->create(['agency_id' => $agency->id]);
    $token = ApiKey::generateToken();

    ApiKey::withoutGlobalScopes()->create([
        'agency_id' => $agency->id,
        'created_by' => $user->id,
        'name' => 'V1 API Test Key',
        'key_prefix' => $token['prefix'],
        'token_hash' => $token['hash'],
        'scopes' => $scopes,
    ]);

    return $token;
}

it('requires a valid key and the appropriate scope', function (): void {
    $agency = Agency::factory()->create();
    $token = createV1ApiKey($agency, [ApiKeyScope::IssuesRead->value]);

    $this->getJson('/api/v1/properties')->assertUnauthorized();

    $this->getJson('/api/v1/properties', [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertForbidden();
});

it('returns only properties belonging to the API key agency', function (): void {
    $agency = Agency::factory()->create();
    $otherAgency = Agency::factory()->create();
    $token = createV1ApiKey($agency, [ApiKeyScope::ScansRead->value]);
    Property::factory()->count(2)->create(['agency_id' => $agency->id]);
    Property::factory()->count(3)->create(['agency_id' => $otherAgency->id]);

    $response = $this->getJson('/api/v1/properties', [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertOk();

    expect($response->json('data'))->toHaveCount(2);
});

it('hides another agency issue behind a not found response', function (): void {
    $agency = Agency::factory()->create();
    $otherAgency = Agency::factory()->create();
    $token = createV1ApiKey($agency, [ApiKeyScope::IssuesRead->value]);
    $issue = Issue::factory()->create(['agency_id' => $otherAgency->id]);

    $this->getJson("/api/v1/issues/{$issue->id}", [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertNotFound();
});

it('filters issues using the requested property and severity', function (): void {
    $agency = Agency::factory()->create();
    $token = createV1ApiKey($agency, [ApiKeyScope::IssuesRead->value]);
    $organization = Organization::factory()->create(['agency_id' => $agency->id]);
    $property = Property::factory()->for($agency)->for($organization)->create();
    Issue::factory()->create([
        'agency_id' => $agency->id,
        'organization_id' => $organization->id,
        'property_id' => $property->id,
        'severity' => IssueSeverity::Critical,
        'status' => IssueStatus::Open,
    ]);
    Issue::factory()->create([
        'agency_id' => $agency->id,
        'organization_id' => $organization->id,
        'property_id' => $property->id,
        'severity' => IssueSeverity::Low,
        'status' => IssueStatus::Open,
    ]);

    $response = $this->getJson('/api/v1/issues?property='.$property->slug.'&severity=critical', [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertOk();

    expect($response->json('data'))->toHaveCount(1)
        ->and($response->json('data.0.severity'))->toBe('critical');
});

it('does not ignore a numeric-looking property filter', function (): void {
    $agency = Agency::factory()->create();
    $token = createV1ApiKey($agency, [ApiKeyScope::IssuesRead->value]);

    $this->getJson('/api/v1/issues?property=0', [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertNotFound();
});

it('queues a scan with the property defaults and supports an explicit standard override', function (): void {
    Queue::fake();

    $agency = Agency::factory()->create();
    $token = createV1ApiKey($agency, [ApiKeyScope::ScansTrigger->value]);
    $organization = Organization::factory()->create(['agency_id' => $agency->id]);
    $property = Property::factory()->for($agency)->for($organization)->create();

    $this->postJson("/api/v1/properties/{$property->slug}/scans", [
        'wcag_version' => 'wcag21',
    ], [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertCreated()
        ->assertJsonPath('data.status', 'pending')
        ->assertJsonPath('data.wcag_version', 'wcag21');

    Queue::assertPushed(RunScanJob::class);
});

it('returns conflict when a scan is already pending for the property', function (): void {
    Queue::fake();

    $agency = Agency::factory()->create();
    $token = createV1ApiKey($agency, [ApiKeyScope::ScansTrigger->value]);
    $organization = Organization::factory()->create(['agency_id' => $agency->id]);
    $property = Property::factory()->for($agency)->for($organization)->create();
    Scan::factory()->create([
        'agency_id' => $agency->id,
        'organization_id' => $organization->id,
        'property_id' => $property->id,
        'status' => ScanStatus::Pending,
    ]);

    $this->postJson("/api/v1/properties/{$property->slug}/scans", [], [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertConflict();

    Queue::assertNothingPushed();
});

it('requires API callers to acknowledge interactive journey actions', function (): void {
    config(['crawler.journey_actions_enabled' => true]);
    Queue::fake();
    $agency = Agency::factory()->create();
    $token = createV1ApiKey($agency, [ApiKeyScope::ScansTrigger->value]);
    $organization = Organization::factory()->create(['agency_id' => $agency->id]);
    $property = Property::factory()->for($agency)->for($organization)->create();
    $journey = ScanJourney::factory()->create([
        'agency_id' => $agency->id,
        'organization_id' => $organization->id,
        'property_id' => $property->id,
        'actions_acknowledged_at' => now(),
    ]);
    ScanJourneyStep::factory()->create([
        'scan_journey_id' => $journey->id,
        'action' => ScanJourneyAction::Click,
        'url' => null,
        'selector' => '#continue',
    ]);
    $headers = ['Authorization' => 'Bearer '.$token['plaintext']];

    $this->postJson("/api/v1/properties/{$property->slug}/scans", ['journey_id' => $journey->id], $headers)
        ->assertUnprocessable()
        ->assertJsonValidationErrors('actions_acknowledged');
    Queue::assertNothingPushed();

    $this->postJson("/api/v1/properties/{$property->slug}/scans", [
        'journey_id' => $journey->id,
        'actions_acknowledged' => true,
    ], $headers)->assertCreated();
    Queue::assertPushed(RunScanJob::class, 1);
});

it('returns an audit report only to a key with report access', function (): void {
    $agency = Agency::factory()->create();
    $token = createV1ApiKey($agency, [ApiKeyScope::ReportsRead->value]);
    $audit = Audit::factory()->create(['agency_id' => $agency->id]);

    $this->getJson("/api/v1/reports/audits/{$audit->id}", [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertOk()
        ->assertJsonPath('data.id', $audit->id);
});
