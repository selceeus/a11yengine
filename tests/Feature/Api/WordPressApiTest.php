<?php

use App\Enums\ApiKeyScope;
use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use App\Models\Agency;
use App\Models\ApiKey;
use App\Models\Finding;
use App\Models\Issue;
use App\Models\Property;
use App\Models\Scan;
use App\Models\ScanPage;
use App\Models\User;
use Illuminate\Support\Facades\Queue;

// ── Helpers ───────────────────────────────────────────────────────────────────

function createWordPressApiKey(Agency $agency): array
{
    $user = User::factory()->create();
    $token = ApiKey::generateToken();

    ApiKey::withoutGlobalScopes()->create([
        'agency_id' => $agency->id,
        'created_by' => $user->id,
        'name' => 'WordPress Test Key',
        'key_prefix' => substr($token['plaintext'], 0, 12).'...',
        'token_hash' => $token['hash'],
        'scopes' => [ApiKeyScope::WordPress->value],
    ]);

    return $token;
}

// ── GET /api/wordpress/properties ────────────────────────────────────────────

it('WordPress properties: returns agency properties for a valid API key', function (): void {
    $agency = Agency::factory()->create();
    $token = createWordPressApiKey($agency);
    Property::factory()->count(2)->create(['agency_id' => $agency->id]);

    $this->getJson('/api/wordpress/properties', [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertOk()
        ->assertJsonStructure(['data', 'generated_at'])
        ->assertJsonCount(2, 'data');
});

it('WordPress properties: returns 401 with no token', function (): void {
    $this->getJson('/api/wordpress/properties')
        ->assertUnauthorized();
});

it('WordPress properties: returns 401 with an invalid token', function (): void {
    $this->getJson('/api/wordpress/properties', [
        'Authorization' => 'Bearer cbda_invalid_token_here',
    ])->assertUnauthorized();
});

it('WordPress properties: returns 403 when API key lacks the wordpress scope', function (): void {
    $agency = Agency::factory()->create();
    $user = User::factory()->create();
    $token = ApiKey::generateToken();

    ApiKey::withoutGlobalScopes()->create([
        'agency_id' => $agency->id,
        'created_by' => $user->id,
        'name' => 'Scans Key',
        'key_prefix' => substr($token['plaintext'], 0, 12).'...',
        'token_hash' => $token['hash'],
        'scopes' => [ApiKeyScope::ScansRead->value],
    ]);

    $this->getJson('/api/wordpress/properties', [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertForbidden();
});

it('WordPress properties: only returns properties for the authenticated agency', function (): void {
    $agency = Agency::factory()->create();
    $other = Agency::factory()->create();
    $token = createWordPressApiKey($agency);
    Property::factory()->count(2)->create(['agency_id' => $agency->id]);
    Property::factory()->count(3)->create(['agency_id' => $other->id]);

    $response = $this->getJson('/api/wordpress/properties', [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertOk();

    expect($response->json('data'))->toHaveCount(2);
});

// ── GET /api/wordpress/properties/{slug}/issues ───────────────────────────────

it('WordPress issues: returns open issues for the property', function (): void {
    $agency = Agency::factory()->create();
    $token = createWordPressApiKey($agency);
    $property = Property::factory()->create(['agency_id' => $agency->id]);
    Issue::factory()->count(3)->create([
        'agency_id' => $agency->id,
        'property_id' => $property->id,
        'status' => IssueStatus::Open,
    ]);

    $this->getJson("/api/wordpress/properties/{$property->slug}/issues", [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertOk()
        ->assertJsonStructure(['property', 'data', 'generated_at'])
        ->assertJsonCount(3, 'data');
});

it('WordPress issues: excludes resolved issues', function (): void {
    $agency = Agency::factory()->create();
    $token = createWordPressApiKey($agency);
    $property = Property::factory()->create(['agency_id' => $agency->id]);
    Issue::factory()->count(2)->create([
        'agency_id' => $agency->id,
        'property_id' => $property->id,
        'status' => IssueStatus::Open,
    ]);
    Issue::factory()->count(1)->resolved()->create([
        'agency_id' => $agency->id,
        'property_id' => $property->id,
    ]);

    $response = $this->getJson("/api/wordpress/properties/{$property->slug}/issues", [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertOk();

    expect($response->json('data'))->toHaveCount(2);
});

it('WordPress issues: returns 404 for an unknown property slug', function (): void {
    $agency = Agency::factory()->create();
    $token = createWordPressApiKey($agency);

    $this->getJson('/api/wordpress/properties/does-not-exist/issues', [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertNotFound();
});

it('WordPress findings: returns locations from the latest completed scan for the issue', function (): void {
    $agency = Agency::factory()->create();
    $token = createWordPressApiKey($agency);
    $property = Property::factory()->create(['agency_id' => $agency->id]);
    $issue = Issue::factory()->create([
        'agency_id' => $agency->id,
        'property_id' => $property->id,
        'status' => IssueStatus::Open,
        'page_url' => 'https://example.com/about/',
    ]);
    $attributes = ['agency_id' => $agency->id, 'property_id' => $property->id, 'issue_id' => $issue->id, 'page_url' => $issue->page_url];
    $old = Scan::factory()->completed()->create(['agency_id' => $agency->id, 'property_id' => $property->id, 'completed_at' => now()->subDay()]);
    $latest = Scan::factory()->completed()->create(['agency_id' => $agency->id, 'property_id' => $property->id, 'completed_at' => now()]);
    $running = Scan::factory()->running()->create(['agency_id' => $agency->id, 'property_id' => $property->id]);
    Finding::factory()->create($attributes + ['scan_id' => $old->id, 'element_identifier' => '#old']);
    $first = Finding::factory()->create($attributes + ['scan_id' => $latest->id, 'element_identifier' => '#first', 'element_html' => '<input value="private">']);
    Finding::factory()->create($attributes + ['scan_id' => $latest->id, 'element_identifier' => '#second']);
    Finding::factory()->create($attributes + ['scan_id' => $running->id, 'element_identifier' => '#running']);

    $this->getJson("/api/wordpress/properties/{$property->slug}/issues/{$issue->id}/findings", [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertOk()
        ->assertJsonPath('issue_id', $issue->id)
        ->assertJsonPath('page_url', $issue->page_url)
        ->assertJsonPath('scan.id', $latest->id)
        ->assertJsonPath('scan.is_journey', false)
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.id', $first->id)
        ->assertJsonPath('data.0.element_identifier', '#first')
        ->assertJsonPath('truncated', false)
        ->assertJsonMissingPath('data.0.element_html');
});

it('WordPress findings: reports unavailable completed findings without claiming a clear page', function (): void {
    $agency = Agency::factory()->create();
    $token = createWordPressApiKey($agency);
    $property = Property::factory()->create(['agency_id' => $agency->id]);
    $issue = Issue::factory()->create(['agency_id' => $agency->id, 'property_id' => $property->id, 'status' => IssueStatus::Open]);

    $this->getJson("/api/wordpress/properties/{$property->slug}/issues/{$issue->id}/findings", [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertOk()
        ->assertJsonPath('scan', null)
        ->assertJsonCount(0, 'data')
        ->assertJsonPath('truncated', false);
});

it('WordPress findings: marks deleted journeys and reports truncated locations', function (): void {
    $agency = Agency::factory()->create();
    $token = createWordPressApiKey($agency);
    $property = Property::factory()->create(['agency_id' => $agency->id]);
    $issue = Issue::factory()->create(['agency_id' => $agency->id, 'property_id' => $property->id, 'status' => IssueStatus::Open]);
    $scan = Scan::factory()->completed()->create([
        'agency_id' => $agency->id,
        'property_id' => $property->id,
        'scan_journey_id' => null,
        'scan_config' => ['journey_fingerprint' => 'previously-deleted-journey'],
    ]);

    foreach (range(1, 101) as $number) {
        Finding::factory()->create([
            'agency_id' => $agency->id,
            'property_id' => $property->id,
            'issue_id' => $issue->id,
            'page_url' => $issue->page_url,
            'scan_id' => $scan->id,
            'element_identifier' => '#element-'.$number,
        ]);
    }

    $this->getJson("/api/wordpress/properties/{$property->slug}/issues/{$issue->id}/findings", [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertOk()
        ->assertJsonPath('scan.is_journey', true)
        ->assertJsonCount(100, 'data')
        ->assertJsonPath('truncated', true);
});

it('WordPress findings: preserves journey state when the journey record is missing', function (): void {
    $agency = Agency::factory()->create();
    $token = createWordPressApiKey($agency);
    $property = Property::factory()->create(['agency_id' => $agency->id]);
    $issue = Issue::factory()->create(['agency_id' => $agency->id, 'property_id' => $property->id, 'status' => IssueStatus::Open]);
    $scan = Scan::factory()->completed()->create(['agency_id' => $agency->id, 'property_id' => $property->id, 'scan_journey_id' => null]);
    $page = ScanPage::factory()->create(['agency_id' => $agency->id, 'scan_id' => $scan->id, 'url' => $issue->page_url]);
    Finding::factory()->create([
        'agency_id' => $agency->id,
        'property_id' => $property->id,
        'issue_id' => $issue->id,
        'scan_id' => $scan->id,
        'scan_page_id' => $page->id,
        'page_url' => $issue->page_url,
    ]);
    $page->update(['journey_step_key' => '75cb90b6-6b7b-4ce0-95ab-c7fcf07fb953', 'journey_step_label' => 'Open menu']);

    $this->getJson("/api/wordpress/properties/{$property->slug}/issues/{$issue->id}/findings", [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertOk()
        ->assertJsonPath('scan.is_journey', true)
        ->assertJsonPath('data.0.journey_step_label', 'Open menu');
});

it('WordPress findings: enforces the agency, property and active issue boundaries', function (): void {
    $agency = Agency::factory()->create();
    $other = Agency::factory()->create();
    $token = createWordPressApiKey($agency);
    $property = Property::factory()->create(['agency_id' => $agency->id]);
    $otherProperty = Property::factory()->create(['agency_id' => $other->id]);
    $otherIssue = Issue::factory()->create(['agency_id' => $other->id, 'property_id' => $otherProperty->id, 'status' => IssueStatus::Open]);
    $resolved = Issue::factory()->resolved()->create(['agency_id' => $agency->id, 'property_id' => $property->id]);
    $headers = ['Authorization' => 'Bearer '.$token['plaintext']];

    $this->getJson("/api/wordpress/properties/{$otherProperty->slug}/issues/{$otherIssue->id}/findings", $headers)->assertNotFound();
    $this->getJson("/api/wordpress/properties/{$property->slug}/issues/{$otherIssue->id}/findings", $headers)->assertNotFound();
    $this->getJson("/api/wordpress/properties/{$property->slug}/issues/{$resolved->id}/findings", $headers)->assertNotFound();
    $this->getJson("/api/wordpress/properties/{$property->slug}/issues/{$resolved->id}/findings")->assertUnauthorized();
});

// ── GET /api/wordpress/properties/{slug}/risk-summary ────────────────────────

it('WordPress risk-summary: returns issue counts and null score when no snapshot exists', function (): void {
    $agency = Agency::factory()->create();
    $token = createWordPressApiKey($agency);
    $property = Property::factory()->create(['agency_id' => $agency->id]);
    Issue::factory()->create([
        'agency_id' => $agency->id,
        'property_id' => $property->id,
        'severity' => IssueSeverity::Critical,
        'status' => IssueStatus::Open,
    ]);

    $this->getJson("/api/wordpress/properties/{$property->slug}/risk-summary", [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertOk()
        ->assertJsonPath('risk_score', null)
        ->assertJsonPath('issue_counts.critical', 1)
        ->assertJsonPath('issue_counts.total', 1);
});

it('WordPress risk-summary: returns 404 for an unknown property slug', function (): void {
    $agency = Agency::factory()->create();
    $token = createWordPressApiKey($agency);

    $this->getJson('/api/wordpress/properties/no-such-property/risk-summary', [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertNotFound();
});

// ── POST /api/wordpress/properties/{slug}/scans ───────────────────────────────

it('WordPress scans: queues a scan and returns 201 with scan data', function (): void {
    Queue::fake();

    $agency = Agency::factory()->create();
    $token = createWordPressApiKey($agency);
    $property = Property::factory()->create(['agency_id' => $agency->id]);

    $this->postJson("/api/wordpress/properties/{$property->slug}/scans", [], [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertCreated()
        ->assertJsonStructure(['scan_id', 'property', 'status', 'message', 'created_at'])
        ->assertJsonPath('status', 'pending');

    Queue::assertCount(1);
});

it('WordPress scans: returns 404 for an unknown property slug', function (): void {
    Queue::fake();

    $agency = Agency::factory()->create();
    $token = createWordPressApiKey($agency);

    $this->postJson('/api/wordpress/properties/no-such-property/scans', [], [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertNotFound();
});

// ── Rate limiting ─────────────────────────────────────────────────────────────

it('WordPress routes: returns 429 after exceeding the rate limit', function (): void {
    $agency = Agency::factory()->create();
    $token = createWordPressApiKey($agency);

    // Exhaust the 60 requests-per-minute limit.
    for ($i = 0; $i < 60; $i++) {
        $this->getJson('/api/wordpress/properties', [
            'Authorization' => 'Bearer '.$token['plaintext'],
        ]);
    }

    $this->getJson('/api/wordpress/properties', [
        'Authorization' => 'Bearer '.$token['plaintext'],
    ])->assertTooManyRequests();
})->group('throttle');
