<?php

use App\Enums\ApiKeyScope;
use App\Enums\FindingSeverity;
use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use App\Enums\ScanJourneyAction;
use App\Enums\ScanStatus;
use App\Jobs\RunScanJob;
use App\Models\Agency;
use App\Models\ApiKey;
use App\Models\Audit;
use App\Models\Finding;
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

it('requires authentication and scan read access for journey endpoints', function (string $endpoint): void {
    $agency = Agency::factory()->create();
    $token = createV1ApiKey($agency, [ApiKeyScope::ScansTrigger->value]);

    $this->getJson('/api/v1/'.$endpoint)->assertUnauthorized();
    $this->getJson('/api/v1/'.$endpoint, [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertForbidden();
})->with(['journeys', 'journeys/1']);

it('cursor paginates only the API key agency journeys in a stable order', function (): void {
    $agency = Agency::factory()->create();
    $token = createV1ApiKey($agency, [ApiKeyScope::ScansRead->value]);
    $property = Property::factory()->create(['agency_id' => $agency->id]);
    $journeys = ScanJourney::factory()->count(26)->create([
        'agency_id' => $agency->id,
        'organization_id' => $property->organization_id,
        'property_id' => $property->id,
    ]);
    ScanJourney::factory()->count(2)->create();
    $headers = ['Authorization' => 'Bearer '.$token['plaintext']];

    $response = $this->getJson('/api/v1/journeys', $headers)->assertOk();
    expect(collect($response->json('data'))->pluck('id')->all())
        ->toBe($journeys->take(25)->pluck('id')->all())
        ->and($response->json('links.next'))->not->toBeNull();

    $this->getJson($response->json('links.next'), $headers)->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $journeys->last()->id)
        ->assertJsonPath('links.next', null);
});

it('hides foreign journeys and rejects invalid journey identifiers', function (): void {
    $agency = Agency::factory()->create();
    $token = createV1ApiKey($agency, [ApiKeyScope::ScansRead->value]);
    $foreignJourney = ScanJourney::factory()->create();

    foreach ([$foreignJourney->id, '0', '9999999999999999999999999999999999999999', 'invalid'] as $id) {
        $this->getJson("/api/v1/journeys/{$id}", [
            'Authorization' => 'Bearer '.$token['plaintext'],
        ])->assertNotFound();
    }
});

it('reviews ordered safe step summaries without exposing saved inputs or executing actions', function (bool $approved): void {
    Queue::fake();
    $agency = Agency::factory()->create();
    $token = createV1ApiKey($agency, [ApiKeyScope::ScansRead->value]);
    $property = Property::factory()->create(['agency_id' => $agency->id]);
    $journey = ScanJourney::factory()->create([
        'agency_id' => $agency->id,
        'organization_id' => $property->organization_id,
        'property_id' => $property->id,
        'actions_acknowledged_at' => $approved ? now() : null,
    ]);
    $press = ScanJourneyStep::factory()->create([
        'scan_journey_id' => $journey->id,
        'position' => 2,
        'label' => 'Continue',
        'action' => ScanJourneyAction::Press,
        'url' => null,
        'selector' => '#private-input',
        'value' => 'Enter',
        'is_sensitive' => false,
    ]);
    $fill = ScanJourneyStep::factory()->create([
        'scan_journey_id' => $journey->id,
        'position' => 1,
        'label' => 'Sign in',
        'action' => ScanJourneyAction::Fill,
        'url' => null,
        'selector' => '#private-input',
        'value' => 'private-password',
        'is_sensitive' => true,
    ]);
    ScanJourneyStep::factory()->create([
        'scan_journey_id' => $journey->id,
        'position' => 0,
        'label' => 'Open page',
        'url' => 'https://example.com/start?token=private-url',
    ]);
    $headers = ['Authorization' => 'Bearer '.$token['plaintext']];

    foreach (['/api/v1/journeys', "/api/v1/journeys/{$journey->id}"] as $endpoint) {
        $response = $this->getJson($endpoint, $headers)->assertOk();
        $data = $response->json($endpoint === '/api/v1/journeys' ? 'data.0' : 'data');
        expect($data['steps'])->toBe([
            ['label' => 'Open page', 'action' => 'visit'],
            ['label' => 'Sign in', 'action' => 'fill'],
            ['label' => 'Continue', 'action' => 'press'],
        ])->and($data['steps_count'])->toBe(3)
            ->and($data['has_actions'])->toBeTrue()
            ->and($data['actions_approved'])->toBe($approved)
            ->and($data['property']['id'])->toBe($journey->property_id)
            ->and($data['fingerprint'])->toMatch('/^[a-f0-9]{64}$/');

        foreach (['private-password', 'Enter', '#private-input', 'private-url', $fill->getRawOriginal('value'), $press->getRawOriginal('value')] as $secret) {
            expect($response->getContent())->not->toContain($secret);
        }
    }

    Queue::assertNothingPushed();
})->with([false, true]);

it('accepts a reviewed fingerprint but rejects a journey changed after API review', function (): void {
    Queue::fake();
    $agency = Agency::factory()->create();
    $token = createV1ApiKey($agency, [ApiKeyScope::ScansRead->value, ApiKeyScope::ScansTrigger->value]);
    $property = Property::factory()->create(['agency_id' => $agency->id]);
    $journey = ScanJourney::factory()->create([
        'agency_id' => $agency->id,
        'organization_id' => $property->organization_id,
        'property_id' => $property->id,
    ]);
    $step = ScanJourneyStep::factory()->create(['scan_journey_id' => $journey->id]);
    $headers = ['Authorization' => 'Bearer '.$token['plaintext']];
    $fingerprint = $this->getJson("/api/v1/journeys/{$journey->id}", $headers)->assertOk()->json('data.fingerprint');
    $step->update(['label' => 'Changed since review']);

    $this->postJson("/api/v1/properties/{$journey->property->slug}/scans", [
        'journey_id' => $journey->id,
        'journey_fingerprint' => $fingerprint,
    ], $headers)->assertUnprocessable()->assertJsonValidationErrors('scan_journey_id');
    Queue::assertNothingPushed();

    $currentFingerprint = $this->getJson("/api/v1/journeys/{$journey->id}", $headers)->assertOk()->json('data.fingerprint');
    expect($currentFingerprint)->not->toBe($fingerprint);
    $this->postJson("/api/v1/properties/{$journey->property->slug}/scans", [
        'journey_id' => $journey->id,
        'journey_fingerprint' => $currentFingerprint,
    ], $headers)->assertCreated();
    expect(Scan::query()->firstOrFail()->scan_config['journey_fingerprint'])->toBe($currentFingerprint);
    Queue::assertPushed(RunScanJob::class, 1);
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

it('filters issues using the requested property and severity', function (string $propertyKey): void {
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

    $response = $this->getJson('/api/v1/issues?property='.$property->{$propertyKey}.'&severity=critical', [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertOk();

    expect($response->json('data'))->toHaveCount(1)
        ->and($response->json('data.0.severity'))->toBe('critical');
})->with(['slug', 'id']);

it('does not ignore a numeric-looking property filter', function (string $propertyFilter): void {
    $agency = Agency::factory()->create();
    $token = createV1ApiKey($agency, [ApiKeyScope::IssuesRead->value]);

    $this->getJson('/api/v1/issues?property='.$propertyFilter, [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertNotFound();
})->with(['0', '9999999999999999999999999999999999999999']);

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
    $property = Property::factory()->create(['agency_id' => $agency->id]);
    $scan = Scan::factory()->completed()->create([
        'agency_id' => $agency->id,
        'property_id' => $property->id,
        'total_violations' => 12,
    ]);
    $audit = Audit::factory()->create([
        'agency_id' => $agency->id,
        'property_id' => $property->id,
        'source_scan_ids' => [$scan->id],
        'summary_statistics' => ['total_violations' => 999],
    ]);

    Finding::factory()->count(2)->create([
        'agency_id' => $agency->id,
        'scan_id' => $scan->id,
        'property_id' => $property->id,
        'severity' => FindingSeverity::CRITICAL,
    ]);
    Finding::factory()->create([
        'agency_id' => $agency->id,
        'scan_id' => $scan->id,
        'property_id' => $property->id,
        'rule_key' => 'sr-labels',
        'severity' => FindingSeverity::CRITICAL,
    ]);

    $this->getJson("/api/v1/reports/audits/{$audit->id}", [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertOk()
        ->assertJsonPath('data.id', $audit->id)
        ->assertJsonPath('data.summary_statistics.total_issues', 12)
        ->assertJsonPath('data.summary_statistics.critical', 2);
});
