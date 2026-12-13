<?php

use App\Domain\Risk\CalculateRiskTrendMetrics;
use App\Enums\IssueActivityType;
use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use App\Enums\ScanPageStatus;
use App\Models\Agency;
use App\Models\Finding;
use App\Models\Issue;
use App\Models\IssueActivity;
use App\Models\Organization;
use App\Models\Property;
use App\Models\Scan;
use App\Models\ScanPage;
use Carbon\CarbonImmutable;

uses(Illuminate\Foundation\Testing\RefreshDatabase::class);

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
    ]);
    $this->calculator = app(CalculateRiskTrendMetrics::class);
});

it('calculates the fixed severity age and wcag weighted index per distinct audited page', function (): void {
    $asOf = CarbonImmutable::parse('2026-06-01');

    $issue = Issue::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'severity' => IssueSeverity::Critical,
        'status' => IssueStatus::Open,
        'page_url' => 'https://example.test/one',
        'wcag_criteria' => '1.1.1 A',
        'risk_weight' => 10,
        'first_detected_at' => $asOf->subDays(91),
        'created_at' => $asOf->subDays(91),
        'occurrence_count' => 999,
    ]);

    $persistenceScan = Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'completed_at' => $asOf->subDays(2),
        'updated_at' => $asOf->subDays(2),
    ]);

    foreach ([1, 2] as $_) {
        Finding::factory()->create([
            'agency_id' => $this->agency->id,
            'property_id' => $this->property->id,
            'scan_id' => $persistenceScan->id,
            'issue_id' => $issue->id,
            'detected_at' => $asOf->subDays(10),
        ]);
    }

    $initialCoverageScan = Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'completed_at' => $asOf->subDays(2),
        'updated_at' => $asOf->subDays(2),
    ]);

    foreach (['/one', '/two'] as $path) {
        ScanPage::factory()->scanned()->create([
            'agency_id' => $this->agency->id,
            'scan_id' => $initialCoverageScan->id,
            'url' => 'https://example.test'.$path,
            'status' => ScanPageStatus::Scanned,
            'created_at' => $asOf->subDays(2),
            'updated_at' => $asOf->subDays(2),
        ]);
    }

    $partialScan = Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'completed_at' => $asOf->subDay(),
        'updated_at' => $asOf->subDay(),
    ]);
    ScanPage::factory()->scanned()->create([
        'agency_id' => $this->agency->id,
        'scan_id' => $partialScan->id,
        'url' => 'https://example.test/one',
        'status' => ScanPageStatus::Scanned,
        'created_at' => $asOf->subDay(),
        'updated_at' => $asOf->subDay(),
    ]);

    $metrics = $this->calculator->handle($this->property, $asOf);

    expect($metrics['audited_page_count'])->toBe(2)
        ->and($metrics['audited_property_count'])->toBe(1)
        ->and($metrics['persistence_count'])->toBe(1)
        ->and($metrics['raw_weighted_score'])->toBe(10)
        ->and($metrics['risk_index'])->toBe(55)
        ->and($metrics['risk_band'])->toBe('High')
        ->and($metrics['severity_breakdown'])->toBe([
            'critical' => 1,
            'high' => 0,
            'medium' => 0,
            'low' => 0,
        ]);
});

it('marks index unavailable without a denominator and treats unknown wcag criteria neutrally', function (): void {
    $asOf = CarbonImmutable::parse('2026-06-01');

    $metrics = $this->calculator->handle($this->property, $asOf);
    expect($metrics['risk_index'])->toBeNull()
        ->and($metrics['risk_band'])->toBeNull()
        ->and($metrics['audited_page_count'])->toBe(0);

    $scan = Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'completed_at' => $asOf->subDay(),
        'updated_at' => $asOf->subDay(),
    ]);
    $pageUrl = 'https://example.test/audited';
    ScanPage::factory()->scanned()->create([
        'agency_id' => $this->agency->id,
        'scan_id' => $scan->id,
        'url' => $pageUrl,
        'created_at' => $asOf->subDay(),
        'updated_at' => $asOf->subDay(),
    ]);

    Issue::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'severity' => IssueSeverity::Critical,
        'status' => IssueStatus::Open,
        'page_url' => $pageUrl,
        'wcag_criteria' => null,
        'first_detected_at' => $asOf->subDay(),
        'created_at' => $asOf->subDay(),
        'risk_weight' => 50,
    ]);

    $metrics = $this->calculator->handle($this->property, $asOf);

    expect($metrics['audited_page_count'])->toBe(1)
        ->and($metrics['audited_property_count'])->toBe(1)
        ->and($metrics['risk_index'])->toBe(44)
        ->and($metrics['risk_band'])->toBe('Moderate');
});

it('counts only issues on the audited inventory and excludes properties without coverage', function (): void {
    $asOf = CarbonImmutable::today();
    $coveredProperty = $this->property;
    $uncoveredProperty = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
    ]);

    $scan = Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $coveredProperty->id,
        'completed_at' => $asOf->subDay(),
        'updated_at' => $asOf->subDay(),
    ]);

    foreach (['https://example.test/one', 'https://example.test/two'] as $url) {
        ScanPage::factory()->scanned()->create([
            'agency_id' => $this->agency->id,
            'scan_id' => $scan->id,
            'url' => $url,
            'created_at' => $asOf->subDay(),
            'updated_at' => $asOf->subDay(),
        ]);
    }

    $issueAttributes = [
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'severity' => IssueSeverity::Critical,
        'status' => IssueStatus::Open,
        'wcag_criteria' => '1.1.1 A',
        'first_detected_at' => $asOf,
        'created_at' => $asOf,
    ];

    Issue::factory()->create($issueAttributes + [
        'property_id' => $coveredProperty->id,
        'page_url' => 'https://example.test/one',
        'risk_weight' => 10,
    ]);
    Issue::factory()->create($issueAttributes + [
        'property_id' => $coveredProperty->id,
        'page_url' => 'https://example.test/never-audited',
        'risk_weight' => 500,
    ]);
    Issue::factory()->create($issueAttributes + [
        'property_id' => $uncoveredProperty->id,
        'page_url' => 'https://example.test/uncovered-property',
        'risk_weight' => 1000,
    ]);

    $metrics = $this->calculator->handle($this->organization, $asOf);

    expect($metrics['audited_page_count'])->toBe(2)
        ->and($metrics['audited_property_count'])->toBe(1)
        ->and($metrics['raw_weighted_score'])->toBe(10)
        ->and($metrics['risk_index'])->toBe(38)
        ->and($metrics['severity_breakdown'])->toBe([
            'critical' => 1,
            'high' => 0,
            'medium' => 0,
            'low' => 0,
        ])
        ->and($metrics['new_issue_count'])->toBe(1);
});

it('uses calendar-day age boundaries regardless of detection time', function (): void {
    $asOf = CarbonImmutable::parse('2026-06-01');
    $scan = Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'completed_at' => $asOf->subDay(),
        'updated_at' => $asOf->subDay(),
    ]);
    $pageUrl = 'https://example.test/age-boundaries';

    ScanPage::factory()->scanned()->create([
        'agency_id' => $this->agency->id,
        'scan_id' => $scan->id,
        'url' => $pageUrl,
        'created_at' => $asOf->subDay(),
        'updated_at' => $asOf->subDay(),
    ]);

    foreach ([30, 31, 60, 61, 90, 91] as $days) {
        $detectedAt = $asOf->subDays($days)->startOfDay()->addHours(12);

        Issue::factory()->create([
            'agency_id' => $this->agency->id,
            'organization_id' => $this->organization->id,
            'property_id' => $this->property->id,
            'page_url' => $pageUrl,
            'severity' => IssueSeverity::Critical,
            'status' => IssueStatus::Open,
            'wcag_criteria' => '1.1.1 A',
            'first_detected_at' => $detectedAt,
            'created_at' => $detectedAt,
            'risk_weight' => 10,
        ]);
    }

    $metrics = $this->calculator->handle($this->property, $asOf);

    expect($metrics['risk_index'])->toBe(91)
        ->and($metrics['severity_breakdown']['critical'])->toBe(6);
});

it('reconstructs active issue status and resolved events from status activity history', function (): void {
    $createdAt = CarbonImmutable::parse('2026-01-01');
    $resolvedAt = CarbonImmutable::parse('2026-05-15');
    $issue = Issue::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'severity' => IssueSeverity::High,
        'status' => IssueStatus::Resolved,
        'wcag_criteria' => '1.4.3 AA',
        'first_detected_at' => $createdAt,
        'created_at' => $createdAt,
        'resolved_at' => $resolvedAt,
        'page_url' => 'https://example.test/historical',
    ]);
    $scan = Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'completed_at' => $createdAt->addDays(2),
        'updated_at' => $createdAt->addDays(2),
    ]);
    ScanPage::factory()->scanned()->create([
        'agency_id' => $this->agency->id,
        'scan_id' => $scan->id,
        'url' => 'https://example.test/historical',
        'created_at' => $createdAt->addDays(2),
        'updated_at' => $createdAt->addDays(2),
    ]);

    IssueActivity::query()->create([
        'issue_id' => $issue->id,
        'type' => IssueActivityType::StatusChange,
        'metadata' => ['from' => 'open', 'to' => 'resolved'],
        'created_at' => $resolvedAt,
    ]);

    expect($issue->activities()->count())->toBe(1)
        ->and($issue->activities()->first()->metadata['to'])->toBe('resolved')
        ->and(IssueActivity::query()
            ->where('issue_id', $issue->id)
            ->where('type', IssueActivityType::StatusChange->value)
            ->count())->toBe(1);

    $historical = $this->calculator->handle($this->property, CarbonImmutable::parse('2026-05-01'));
    $resolvedDay = $this->calculator->handle($this->property, $resolvedAt);
    $current = $this->calculator->handle($this->property, CarbonImmutable::parse('2026-05-20'));

    expect($historical['severity_breakdown']['high'])->toBe(1)
        ->and($historical['resolved_issue_count'])->toBe(0)
        ->and($resolvedDay['resolved_issue_count'])->toBe(1)
        ->and($resolvedDay['net_issue_delta_30d'])->toBe(-1)
        ->and($current['severity_breakdown']['high'])->toBe(0)
        ->and($current['resolved_issue_count'])->toBe(0)
        ->and($current['new_issue_count'])->toBe(0)
        ->and($current['net_issue_delta_30d'])->toBe(-1);
});

it('marks historical index unavailable when a terminal status has no recoverable timestamp', function (): void {
    $asOf = CarbonImmutable::parse(now()->subDays(10)->toDateString());
    $scan = Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'completed_at' => $asOf->subDay(),
        'updated_at' => $asOf->subDay(),
    ]);
    $pageUrl = 'https://example.test/status-history';
    ScanPage::factory()->scanned()->create([
        'agency_id' => $this->agency->id,
        'scan_id' => $scan->id,
        'url' => $pageUrl,
        'created_at' => $asOf->subDay(),
        'updated_at' => $asOf->subDay(),
    ]);
    Issue::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'status' => IssueStatus::Ignored,
        'page_url' => $pageUrl,
        'wcag_criteria' => '1.1.1 A',
        'first_detected_at' => $asOf->subDays(20),
        'created_at' => $asOf->subDays(20),
        'resolved_at' => null,
    ]);

    $metrics = $this->calculator->handle($this->property, $asOf);

    expect($metrics['risk_index'])->toBeNull()
        ->and($metrics['risk_index_unavailable_reason'])->toBe('unknown_status_history')
        ->and($metrics['severity_breakdown'])->toBeNull()
        ->and($metrics['persistence_count'])->toBeNull()
        ->and($metrics['resolved_issue_count'])->toBeNull();
});
