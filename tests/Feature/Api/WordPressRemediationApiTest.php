<?php

use App\Domain\WordPress\PageUrlKey;
use App\Enums\ActivityLogEvent;
use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use App\Models\ActivityLog;
use App\Models\Agency;
use App\Models\ContentAudit;
use App\Models\Finding;
use App\Models\Issue;
use App\Models\IssueCluster;
use App\Models\Property;
use App\Models\RiskAdvisory;
use App\Models\Scan;
use App\Models\ScanPage;
use Illuminate\Support\Facades\DB;

/** @return array{0: Property, 1: array<string, string>} */
function wordPressRemediationProperty(): array
{
    $agency = Agency::factory()->create();
    $token = createWordPressApiKey($agency);
    $property = Property::factory()->create(['agency_id' => $agency->id, 'slug' => 'site']);

    return [$property, ['Authorization' => 'Bearer '.$token['plaintext']]];
}

function wordPressIssue(Property $property, array $attributes = []): Issue
{
    return Issue::factory()->create([
        'agency_id' => $property->agency_id,
        'organization_id' => $property->organization_id,
        'property_id' => $property->id,
        ...$attributes,
    ]);
}

function wordPressReport(string $factory, Property $property): mixed
{
    return $factory::factory()->state([
        'agency_id' => $property->agency_id,
        'organization_id' => $property->organization_id,
        'property_id' => $property->id,
    ]);
}

it('normalizes WordPress page URLs without merging distinct pages', function (string $url, ?string $expected): void {
    expect(PageUrlKey::for($url))->toBe($expected);
})->with([
    ['https://SITE.test:443/About/?a=1#section', 'https://site.test:443/About/?a=1'],
    ['http://SITE.test:80', 'http://site.test:80/'],
    ['https://site.test/About/', 'https://site.test:443/About/'],
    ['https://site.test/about/', 'https://site.test:443/about/'],
    ['https://site.test/about', 'https://site.test:443/about'],
    ['https://site.test/%61bout/', 'https://site.test:443/%61bout/'],
    ['https://site.test/about/?lang=fr', 'https://site.test:443/about/?lang=fr'],
    ['https://other.test/about/', 'https://other.test:443/about/'],
    ['https://user@site.test/about/', null],
    ['ftp://site.test/about/', null],
]);

it('paginates and filters active issues without the top-50 cap', function (): void {
    [$property, $headers] = wordPressRemediationProperty();
    foreach (range(1, 55) as $number) {
        wordPressIssue($property, ['severity' => IssueSeverity::Low, 'page_url' => "https://site.test/p/{$number}", 'risk_weight' => 1]);
    }
    $target = wordPressIssue($property, ['severity' => IssueSeverity::Critical, 'page_url' => 'https://SITE.test:443/About/#x', 'rule_key' => 'image-alt']);
    wordPressIssue($property, ['page_url' => 'https://site.test/about/']);
    Issue::factory()->create(['rule_key' => 'image-alt']);

    $this->getJson('/api/wordpress/properties/site/issue-list?per_page=50&page=2', $headers)
        ->assertOk()
        ->assertJsonPath('meta.total', 57)
        ->assertJsonPath('meta.last_page', 2)
        ->assertJsonCount(7, 'data');

    $this->getJson('/api/wordpress/properties/site/issue-list?severity=critical&search=image', $headers)
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $target->id);

    $this->getJson('/api/wordpress/properties/site/issue-list?page_url='.urlencode('https://site.test/About/'), $headers)
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $target->id);

    $this->getJson('/api/wordpress/properties/site/issue-list?status=resolved', $headers)->assertUnprocessable();
});

it('returns batched page counts matching URLs like the plugin', function (): void {
    [$property, $headers] = wordPressRemediationProperty();
    wordPressIssue($property, ['page_url' => 'https://site.test/about/', 'severity' => IssueSeverity::High]);
    wordPressIssue($property, ['page_url' => 'https://SITE.test/about/', 'severity' => IssueSeverity::Low]);
    wordPressIssue($property, ['page_url' => 'https://other.test/about/']);

    $this->postJson('/api/wordpress/properties/site/page-counts', [
        'urls' => ['https://site.test/about/', 'https://site.test/contact/'],
    ], $headers)
        ->assertOk()
        ->assertJsonPath('data.0.counts.total', 2)
        ->assertJsonPath('data.0.counts.high', 1)
        ->assertJsonPath('data.1.counts.total', 0);
});

it('matches indexed and temporarily unindexed issues and updates the index when a URL changes', function (): void {
    [$property, $headers] = wordPressRemediationProperty();
    $indexed = wordPressIssue($property, ['page_url' => 'https://SITE.test:443/about/#part', 'severity' => IssueSeverity::High]);
    $unindexed = wordPressIssue($property, ['page_url' => 'https://site.test/about/', 'severity' => IssueSeverity::Low]);
    wordPressIssue($property, ['page_url' => 'https://other.test/about/']);
    Issue::withoutGlobalScopes()->whereKey($unindexed->id)->update(['wordpress_page_url_hash' => null]);

    $url = '/api/wordpress/properties/site/issue-list?page_url='.urlencode('https://site.test/about/');
    $this->getJson($url, $headers)
        ->assertOk()
        ->assertJsonPath('meta.total', 2)
        ->assertJsonMissingPath('data.0.wordpress_page_url_hash');

    $this->postJson('/api/wordpress/properties/site/page-counts', ['urls' => ['https://site.test/about/']], $headers)
        ->assertOk()
        ->assertJsonPath('data.0.counts.total', 2)
        ->assertJsonPath('data.0.counts.high', 1)
        ->assertJsonPath('data.0.counts.low', 1);

    $indexed->update(['page_url' => 'https://site.test/elsewhere/']);

    $this->getJson($url, $headers)->assertOk()->assertJsonPath('meta.total', 1);
    $this->postJson('/api/wordpress/properties/site/page-counts', ['urls' => ['https://site.test/about/']], $headers)
        ->assertOk()
        ->assertJsonPath('data.0.counts.total', 1);
});

it('backfills URL lookup keys for existing and deleted issues', function (): void {
    [$property, $headers] = wordPressRemediationProperty();
    $migration = require database_path('migrations/2026_12_31_144239_add_wordpress_page_url_hash_to_issues_table.php');
    $migration->down();

    [$existing, $deleted, $invalid] = Issue::withoutEvents(function () use ($property): array {
        return [
            wordPressIssue($property, ['page_url' => 'https://SITE.test:443/about/#part']),
            wordPressIssue($property, ['page_url' => 'https://site.test/about/']),
            wordPressIssue($property, ['page_url' => 'not-a-url']),
        ];
    });
    $deleted->delete();
    DB::table('issues')->insert(array_fill(0, 501, [
        'agency_id' => $property->agency_id,
        'organization_id' => $property->organization_id,
        'property_id' => $property->id,
        'page_url' => 'https://bulk.test/page/',
        'rule_key' => 'image-alt',
        'severity' => 'high',
        'status' => 'open',
        'occurrence_count' => 1,
        'risk_weight' => 1,
        'first_detected_at' => now(),
        'last_detected_at' => now(),
    ]));
    $migration->up();

    expect($existing->refresh()->wordpress_page_url_hash)->toBe(PageUrlKey::hash('https://site.test/about/'))
        ->and(Issue::withoutGlobalScopes()->findOrFail($deleted->id)->wordpress_page_url_hash)->toBe(PageUrlKey::hash('https://site.test/about/'))
        ->and($invalid->refresh()->wordpress_page_url_hash)->toBe('')
        ->and(DB::table('issues')->where('wordpress_page_url_hash', PageUrlKey::hash('https://bulk.test/page/'))->count())->toBe(501);

    $this->getJson('/api/wordpress/properties/site/issue-list?page_url='.urlencode('https://site.test/about/'), $headers)
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $existing->id);
    $this->getJson('/api/wordpress/properties/site/issue-list?per_page=50&page=11&page_url='.urlencode('https://bulk.test/page/'), $headers)
        ->assertOk()
        ->assertJsonPath('meta.total', 501)
        ->assertJsonPath('meta.last_page', 11)
        ->assertJsonCount(1, 'data');
    $this->postJson('/api/wordpress/properties/site/page-counts', ['urls' => ['https://bulk.test/page/']], $headers)
        ->assertOk()
        ->assertJsonPath('data.0.counts.total', 501);
});

it('returns cluster counts from current issues and ignores foreign IDs', function (): void {
    [$property, $headers] = wordPressRemediationProperty();
    $open = wordPressIssue($property, ['page_url' => 'https://site.test/a/']);
    $resolved = Issue::factory()->resolved()->create([
        'agency_id' => $property->agency_id,
        'organization_id' => $property->organization_id,
        'property_id' => $property->id,
    ]);
    $foreign = Issue::factory()->create();

    wordPressReport(IssueCluster::class, $property)->completed()->create([
        'clusters' => [
            ['cluster_name' => 'Alt text', 'severity' => 'serious', 'priority' => 'high', 'issue_ids' => [$open->id, $resolved->id, $foreign->id]],
            'not-a-cluster',
        ],
    ]);
    wordPressReport(IssueCluster::class, $property)->failed()->create();

    $response = $this->getJson('/api/wordpress/properties/site/issue-clusters', $headers)
        ->assertOk()
        ->assertJsonPath('attempt.status', 'failed')
        ->assertJsonCount(1, 'report.items')
        ->assertJsonPath('report.items.0.severity', 'high')
        ->assertJsonPath('report.items.0.active_issue_count', 1)
        ->assertJsonPath('report.items.0.resolved_issue_count', 1)
        ->assertJsonPath('report.items.0.missing_issue_count', 1)
        ->assertJsonPath('report.items.0.issues.0.id', $open->id);

    expect($response->getContent())->not->toContain('did not return valid JSON');
});

it('reports whether the latest page scan still detected each issue', function (): void {
    [$property, $headers] = wordPressRemediationProperty();
    $found = wordPressIssue($property, ['page_url' => 'https://site.test/a/', 'risk_weight' => 3]);
    $gone = wordPressIssue($property, ['page_url' => 'https://site.test/a/', 'risk_weight' => 2]);
    wordPressIssue($property, ['page_url' => 'https://site.test/never-scanned/', 'risk_weight' => 1]);

    $scan = Scan::factory()->completed()->create([
        'agency_id' => $property->agency_id,
        'organization_id' => $property->organization_id,
        'property_id' => $property->id,
    ]);
    ScanPage::factory()->scanned()->create(['agency_id' => $property->agency_id, 'scan_id' => $scan->id, 'url' => 'https://site.test/a/']);
    Finding::factory()->create([
        'agency_id' => $property->agency_id,
        'property_id' => $property->id,
        'scan_id' => $scan->id,
        'issue_id' => $found->id,
        'page_url' => 'https://site.test/a/',
    ]);

    $this->getJson('/api/wordpress/properties/site/issue-list', $headers)
        ->assertOk()
        ->assertJsonPath('data.0.last_check.scan_id', $scan->id)
        ->assertJsonPath('data.0.last_check.detected', true)
        ->assertJsonPath('data.1.id', $gone->id)
        ->assertJsonPath('data.1.last_check.detected', false)
        ->assertJsonPath('data.2.last_check', null);
});

it('matches the latest page scan and rule using normalized URLs without merging issues', function (): void {
    [$property, $headers] = wordPressRemediationProperty();
    $found = wordPressIssue($property, ['page_url' => 'https://SITE.test:443/a/#old', 'rule_key' => 'image-alt', 'risk_weight' => 5]);
    $gone = wordPressIssue($property, ['page_url' => 'https://site.test/a/', 'rule_key' => 'link-name', 'risk_weight' => 4]);
    $otherPath = wordPressIssue($property, ['page_url' => 'https://site.test/A/', 'rule_key' => 'image-alt', 'risk_weight' => 3]);
    $otherHost = wordPressIssue($property, ['page_url' => 'https://other.test/a/', 'rule_key' => 'image-alt', 'risk_weight' => 2]);
    $newIssue = wordPressIssue($property, ['page_url' => 'https://site.test/a/', 'rule_key' => 'image-alt', 'risk_weight' => 1]);
    $invalid = wordPressIssue($property, ['page_url' => 'not-a-url', 'rule_key' => 'image-alt', 'risk_weight' => 0]);

    $older = Scan::factory()->completed()->create([
        'agency_id' => $property->agency_id,
        'organization_id' => $property->organization_id,
        'property_id' => $property->id,
        'completed_at' => now()->subDay(),
    ]);
    $latest = Scan::factory()->completed()->create([
        'agency_id' => $property->agency_id,
        'organization_id' => $property->organization_id,
        'property_id' => $property->id,
        'completed_at' => now(),
    ]);
    ScanPage::factory()->scanned()->create(['agency_id' => $property->agency_id, 'scan_id' => $older->id, 'url' => $found->page_url]);
    ScanPage::factory()->scanned()->create(['agency_id' => $property->agency_id, 'scan_id' => $latest->id, 'url' => 'https://site.test/a/']);
    Finding::factory()->create([
        'agency_id' => $property->agency_id,
        'property_id' => $property->id,
        'scan_id' => $latest->id,
        'issue_id' => $newIssue->id,
        'rule_key' => 'image-alt',
        'page_url' => 'https://site.test/a/',
    ]);
    Finding::factory()->create([
        'agency_id' => $property->agency_id,
        'property_id' => $property->id,
        'scan_id' => $latest->id,
        'rule_key' => 'link-name',
        'page_url' => 'https://other.test/a/',
    ]);
    Finding::factory()->create([
        'agency_id' => $property->agency_id,
        'property_id' => $property->id,
        'scan_id' => $latest->id,
        'rule_key' => 'link-name',
        'page_url' => 'https://site.test/A/',
    ]);

    $response = $this->getJson('/api/wordpress/properties/site/issue-list', $headers)->assertOk();
    $issues = collect($response->json('data'))->keyBy('id');

    expect($issues[$found->id]['last_check'])->toMatchArray(['scan_id' => $latest->id, 'detected' => true])
        ->and($issues[$gone->id]['last_check'])->toMatchArray(['scan_id' => $latest->id, 'detected' => false])
        ->and($issues[$otherPath->id]['last_check'])->toBeNull()
        ->and($issues[$otherHost->id]['last_check'])->toBeNull()
        ->and($issues[$invalid->id]['last_check'])->toBeNull()
        ->and($issues[$newIssue->id]['last_check']['detected'])->toBeTrue();
    expect(Issue::withoutGlobalScopes()->whereKey([$found->id, $newIssue->id])->count())->toBe(2);
});

it('suggests who should fix a cluster and identifies the report', function (): void {
    [$property, $headers] = wordPressRemediationProperty();
    $content = wordPressIssue($property, ['rule_key' => 'image-alt']);
    $code = wordPressIssue($property, ['rule_key' => 'color-contrast']);

    $report = wordPressReport(IssueCluster::class, $property)->completed()->create([
        'clusters' => [
            ['cluster_name' => 'Content', 'issue_ids' => [$content->id]],
            ['cluster_name' => 'Code', 'issue_ids' => [$code->id]],
            ['cluster_name' => 'Mixed', 'issue_ids' => [$content->id, $code->id]],
        ],
    ]);

    $this->getJson('/api/wordpress/properties/site/issue-clusters', $headers)
        ->assertOk()
        ->assertJsonPath('report.id', $report->id)
        ->assertJsonPath('report.items.0.owner', 'content')
        ->assertJsonPath('report.items.1.owner', 'developer')
        ->assertJsonPath('report.items.2.owner', 'both');
});

it('returns risk priorities without numeric scores', function (): void {
    [$property, $headers] = wordPressRemediationProperty();
    $issue = wordPressIssue($property, ['rule_key' => 'image-alt', 'page_url' => 'https://site.test/a/']);

    wordPressReport(RiskAdvisory::class, $property)->completed()->create([
        'priorities' => [['rank' => 1, 'issue_id' => $issue->id, 'title' => 'Alt', 'rule_key' => 'image-alt', 'severity' => 'moderate', 'risk_reduction_score' => 99, 'ease_of_remediation' => 'easy', 'quick_win' => true]],
    ]);

    $response = $this->getJson('/api/wordpress/properties/site/risk-priorities', $headers)
        ->assertOk()
        ->assertJsonPath('report.items.0.severity', 'medium')
        ->assertJsonPath('report.items.0.issue.id', $issue->id)
        ->assertJsonPath('report.items.0.active_page_count', 1);

    expect($response->getContent())->not->toContain('score');
});

it('returns content audit suggestions and a not-generated state', function (): void {
    [$property, $headers] = wordPressRemediationProperty();

    $this->getJson('/api/wordpress/properties/site/content-audit', $headers)
        ->assertOk()
        ->assertJsonPath('attempt', null)
        ->assertJsonPath('report', null);

    wordPressReport(ContentAudit::class, $property)->completed()->create();

    $this->getJson('/api/wordpress/properties/site/content-audit', $headers)
        ->assertOk()
        ->assertJsonPath('report.items.0.problem', 'Link text "Read more" is ambiguous and does not describe the destination.')
        ->assertJsonPath('report.items.1.severity', 'critical')
        ->assertJsonPath('report.reading_metrics.0.word_count', 690);
});

it('changes an issue status from WordPress and logs it against the API key', function (): void {
    [$property, $headers] = wordPressRemediationProperty();
    $issue = wordPressIssue($property, ['status' => IssueStatus::Open, 'resolved_at' => null]);
    $url = "/api/wordpress/properties/site/issues/{$issue->id}/status";

    $this->postJson($url, ['status' => 'resolved'], $headers)
        ->assertOk()
        ->assertJsonPath('property.slug', 'site')
        ->assertJsonPath('issue.id', $issue->id)
        ->assertJsonPath('issue.status', 'resolved');

    expect($issue->refresh()->resolved_at)->not->toBeNull();
    $log = ActivityLog::withoutGlobalScopes()->where('event', ActivityLogEvent::IssueStatusChanged)->sole();
    expect($log->metadata)->toMatchArray(['from' => 'open', 'to' => 'resolved', 'via' => 'wordpress']);

    $this->postJson($url, ['status' => 'open'], $headers)->assertOk();

    expect($issue->refresh()->status)->toBe(IssueStatus::Open)
        ->and($issue->resolved_at)->toBeNull();
});

it('rejects invalid statuses and issues outside the property', function (): void {
    [$property, $headers] = wordPressRemediationProperty();
    $issue = wordPressIssue($property, ['status' => IssueStatus::Open]);
    $other = Property::factory()->create(['agency_id' => $property->agency_id, 'slug' => 'other']);
    $foreign = wordPressIssue($other, ['status' => IssueStatus::Open]);

    $this->postJson("/api/wordpress/properties/site/issues/{$issue->id}/status", ['status' => 'deleted'], $headers)
        ->assertJsonValidationErrors('status');
    $this->postJson("/api/wordpress/properties/site/issues/{$foreign->id}/status", ['status' => 'ignored'], $headers)
        ->assertNotFound();
    $this->postJson("/api/wordpress/properties/site/issues/{$issue->id}/status", ['status' => 'ignored'])
        ->assertUnauthorized();

    expect($issue->refresh()->status)->toBe(IssueStatus::Open)
        ->and($foreign->refresh()->status)->toBe(IssueStatus::Open);
});

it('scopes remediation endpoints to the API key agency', function (): void {
    [, $headers] = wordPressRemediationProperty();
    Property::factory()->create(['slug' => 'foreign']);

    foreach (['issue-list', 'issue-clusters', 'risk-priorities', 'content-audit'] as $resource) {
        $this->getJson("/api/wordpress/properties/foreign/{$resource}", $headers)->assertNotFound();
    }
});
