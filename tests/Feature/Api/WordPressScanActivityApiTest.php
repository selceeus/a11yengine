<?php

use App\Jobs\GenerateContentAuditJob;
use App\Jobs\RunScanJob;
use App\Models\Agency;
use App\Models\ContentAudit;
use App\Models\Issue;
use App\Models\IssueCluster;
use App\Models\Property;
use App\Models\RiskAdvisory;
use App\Models\Scan;
use App\Services\IpSafetyChecker;
use Illuminate\Support\Facades\Queue;

beforeEach(function (): void {
    Queue::fake();
    $this->mock(IpSafetyChecker::class)->shouldReceive('isSafe')->andReturnTrue();
    $agency = Agency::factory()->create();
    $this->headers = ['Authorization' => 'Bearer '.createWordPressApiKey($agency)['plaintext']];
    $this->property = Property::factory()->create(['agency_id' => $agency->id, 'slug' => 'site', 'base_url' => 'https://site.test']);
    $this->owned = [
        'agency_id' => $agency->id,
        'organization_id' => $this->property->organization_id,
        'property_id' => $this->property->id,
    ];
});

it('queues one scan per scope and reuses an active one', function (): void {
    $url = '/api/wordpress/properties/site/scans';

    $first = $this->postJson($url, ['target_url' => 'https://site.test/about/'], $this->headers)
        ->assertCreated()
        ->json('scan_id');
    $this->postJson($url, ['target_url' => 'https://site.test/about/'], $this->headers)
        ->assertOk()
        ->assertJsonPath('duplicate', true)
        ->assertJsonPath('scan_id', $first);
    $this->postJson($url, [], $this->headers)->assertCreated();
    $this->postJson($url, ['target_url' => 'https://other.test/about/'], $this->headers)->assertUnprocessable();

    Queue::assertPushed(RunScanJob::class, 2);
});

it('queues a page scan for the configured local crawler origin', function (): void {
    config(['crawler.process_env' => [
        'A11YENGINE_CRAWLER_ENVIRONMENT' => 'local',
        'A11YENGINE_CRAWLER_LOCAL_ORIGIN' => 'https://site.local',
    ]]);
    $checker = Mockery::mock(IpSafetyChecker::class)->makePartial()->shouldAllowMockingProtectedMethods();
    $checker->shouldReceive('resolveHost')->andReturn(['127.0.0.1']);
    $this->app->instance(IpSafetyChecker::class, $checker);
    $this->property->update(['base_url' => 'https://site.local']);

    $this->postJson('/api/wordpress/properties/site/scans', [
        'target_url' => 'https://site.local/about/',
    ], $this->headers)->assertCreated();

    Queue::assertPushed(RunScanJob::class);
});

it('lists scans with scope and stalled state but no error details', function (): void {
    Scan::factory()->failed()->create([...$this->owned, 'error_message' => 'C:\secret\path']);
    Scan::factory()->create([...$this->owned, 'target_url' => 'https://site.test/a/', 'created_at' => now()->subDay()]);
    Scan::factory()->create();

    $response = $this->getJson('/api/wordpress/properties/site/scans', $this->headers)
        ->assertOk()
        ->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.scope', 'page')
        ->assertJsonPath('data.0.stalled', true)
        ->assertJsonPath('data.0.active', false)
        ->assertJsonPath('data.1.status', 'failed');

    expect($response->getContent())->not->toContain('secret');
});

it('returns one scan only within the selected property and agency', function (): void {
    $scan = Scan::factory()->failed()->create([...$this->owned, 'target_url' => 'https://site.test/a/', 'error_message' => 'private failure']);
    $other = Property::factory()->create(['agency_id' => $this->property->agency_id, 'slug' => 'other']);
    $otherScan = Scan::factory()->completed()->create(['agency_id' => $other->agency_id, 'organization_id' => $other->organization_id, 'property_id' => $other->id]);
    $foreign = Scan::factory()->completed()->create();
    Scan::factory()->count(21)->create($this->owned);

    $this->getJson('/api/wordpress/properties/site/scans', $this->headers)
        ->assertOk()
        ->assertJsonMissing(['id' => $scan->id]);
    $response = $this->getJson("/api/wordpress/properties/site/scans/{$scan->id}", $this->headers)
        ->assertOk()
        ->assertJsonPath('data.id', $scan->id)
        ->assertJsonPath('data.scope', 'page')
        ->assertJsonPath('data.status', 'failed')
        ->assertJsonPath('data.target_url', 'https://site.test/a/');
    expect($response->getContent())->not->toContain('private failure');
    $this->getJson("/api/wordpress/properties/site/scans/{$otherScan->id}", $this->headers)->assertNotFound();
    $this->getJson("/api/wordpress/properties/site/scans/{$foreign->id}", $this->headers)->assertNotFound();
    $this->getJson('/api/wordpress/properties/site/scans/999999999', $this->headers)->assertNotFound();
    $this->getJson('/api/wordpress/properties/site/scans/999999999999999999999999', $this->headers)->assertNotFound();
    $this->getJson("/api/wordpress/properties/site/scans/{$scan->id}")->assertUnauthorized();
});

it('generates an analysis once while it is queued', function (): void {
    $url = '/api/wordpress/properties/site/content-audit/generate';

    $this->postJson($url, [], $this->headers)->assertStatus(202)->assertJsonPath('status', 'pending');
    $this->postJson($url, [], $this->headers)->assertOk()->assertJsonPath('duplicate', true);

    expect(ContentAudit::withoutGlobalScopes()->count())->toBe(1);
    Queue::assertPushed(GenerateContentAuditJob::class, 1);
});

it('filters reports to a single page', function (): void {
    $here = Issue::factory()->create([...$this->owned, 'rule_key' => 'image-alt', 'page_url' => 'https://site.test/a/']);
    $elsewhere = Issue::factory()->create([...$this->owned, 'rule_key' => 'label', 'page_url' => 'https://site.test/b/']);
    IssueCluster::factory()->completed()->create([...$this->owned, 'clusters' => [
        ['cluster_name' => 'Here', 'issue_ids' => [$here->id, $elsewhere->id]],
        ['cluster_name' => 'Elsewhere', 'issue_ids' => [$elsewhere->id]],
    ]]);
    RiskAdvisory::factory()->completed()->create([...$this->owned, 'priorities' => [
        ['rank' => 1, 'issue_id' => $elsewhere->id, 'rule_key' => 'label'],
        ['rank' => 2, 'issue_id' => $here->id, 'rule_key' => 'image-alt'],
    ]]);
    ContentAudit::factory()->completed()->create([...$this->owned, 'content_issues' => [
        ['page_url' => 'https://SITE.test/a/', 'issue' => 'Here'],
        ['page_url' => 'https://site.test/b/', 'issue' => 'Elsewhere'],
    ]]);
    $query = '?page_url='.urlencode('https://site.test/a/');

    $this->getJson('/api/wordpress/properties/site/issue-clusters'.$query, $this->headers)
        ->assertOk()
        ->assertJsonCount(1, 'report.items')
        ->assertJsonCount(1, 'report.items.0.issues')
        ->assertJsonPath('report.items.0.active_issue_count', 2);
    $this->getJson('/api/wordpress/properties/site/risk-priorities'.$query, $this->headers)
        ->assertOk()
        ->assertJsonCount(1, 'report.items')
        ->assertJsonPath('report.items.0.rank', 2);
    $this->getJson('/api/wordpress/properties/site/content-audit'.$query, $this->headers)
        ->assertOk()
        ->assertJsonCount(1, 'report.items')
        ->assertJsonPath('report.items.0.problem', 'Here');
});
