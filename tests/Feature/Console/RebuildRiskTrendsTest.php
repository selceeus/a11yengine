<?php

use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use App\Enums\ScanPageStatus;
use App\Models\Agency;
use App\Models\Finding;
use App\Models\Issue;
use App\Models\Organization;
use App\Models\Property;
use App\Models\PropertyRiskSnapshot;
use App\Models\RiskSnapshot;
use App\Models\Scan;
use App\Models\ScanPage;

uses(Illuminate\Foundation\Testing\RefreshDatabase::class);

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
    ]);
});

it('defaults to dry-run and leaves occurrence counts and snapshots unchanged', function (): void {
    $issue = Issue::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'occurrence_count' => 12,
    ]);
    $scan = Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    Finding::factory()->create([
        'agency_id' => $this->agency->id,
        'property_id' => $this->property->id,
        'scan_id' => $scan->id,
        'issue_id' => $issue->id,
    ]);
    RiskSnapshot::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'snapshot_date' => now()->subDay(),
        'total_risk_score' => 123,
    ]);

    $this->artisan('risk-trends:rebuild')
        ->expectsOutputToContain('Dry run')
        ->assertSuccessful();

    expect($issue->fresh()->occurrence_count)->toBe(12)
        ->and(RiskSnapshot::query()->whereNull('trend_risk_index')->count())->toBe(1);
});

it('repairs occurrence counts from distinct linked scans and rebuilds snapshots with apply', function (): void {
    $pageUrl = 'https://example.test/page';
    $issue = Issue::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'severity' => IssueSeverity::High,
        'status' => IssueStatus::Open,
        'wcag_criteria' => '1.4.3 AA',
        'risk_weight' => 10,
        'page_url' => $pageUrl,
        'first_detected_at' => now()->subDays(10),
        'occurrence_count' => 12,
    ]);

    $scans = collect(range(1, 2))->map(fn (): Scan => Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'completed_at' => now()->subDays(2),
        'updated_at' => now()->subDays(2),
    ]));

    foreach ([$scans[0], $scans[0], $scans[1]] as $scan) {
        Finding::factory()->create([
            'agency_id' => $this->agency->id,
            'property_id' => $this->property->id,
            'scan_id' => $scan->id,
            'issue_id' => $issue->id,
            'detected_at' => now()->subDays(10),
        ]);
    }

    $pageScan = Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'completed_at' => now()->subDay(),
    ]);
    ScanPage::factory()->scanned()->create([
        'agency_id' => $this->agency->id,
        'scan_id' => $pageScan->id,
        'url' => $pageUrl,
        'status' => ScanPageStatus::Scanned,
        'created_at' => now()->subDay(),
        'updated_at' => now()->subDay(),
    ]);

    $snapshotDate = now()->subDay()->toDateString();
    $riskSnapshot = RiskSnapshot::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'snapshot_date' => $snapshotDate,
        'total_risk_score' => 25,
    ]);
    $propertySnapshot = PropertyRiskSnapshot::query()->create([
        'property_id' => $this->property->id,
        'risk_score' => 25,
        'open_issue_count' => 1,
        'snapshot_date' => $snapshotDate,
        'created_at' => now(),
    ]);

    $this->artisan('risk-trends:rebuild', ['--apply' => true])->assertSuccessful();

    expect($issue->fresh()->occurrence_count)->toBe(2)
        ->and($riskSnapshot->fresh()->trend_risk_index)->not->toBeNull()
        ->and($propertySnapshot->fresh()->trend_risk_index)->not->toBeNull()
        ->and($riskSnapshot->fresh()->trend_raw_score)->toBe(10)
        ->and($propertySnapshot->fresh()->trend_raw_score)->toBe(10)
        ->and($riskSnapshot->fresh()->audited_property_count)->toBe(1)
        ->and($propertySnapshot->fresh()->audited_property_count)->toBe(1)
        ->and($riskSnapshot->fresh()->total_risk_score)->toBe(25);
});
