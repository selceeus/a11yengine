<?php

use App\Enums\IssueSeverity;
use App\Models\Agency;
use App\Models\ContentAudit;
use App\Models\Issue;
use App\Models\IssueCluster;
use App\Models\Property;
use App\Models\RiskAdvisory;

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
