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

    $coverageScan = Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'completed_at' => $asOf->subDay(),
        'updated_at' => $asOf->subDay(),
    ]);

    foreach (['/one', '/two', '/two'] as $path) {
        ScanPage::factory()->scanned()->create([
            'agency_id' => $this->agency->id,
            'scan_id' => $coverageScan->id,
            'url' => 'https://example.test'.$path,
            'status' => ScanPageStatus::Scanned,
            'created_at' => $asOf->subDay(),
            'updated_at' => $asOf->subDay(),
        ]);
    }

    $metrics = $this->calculator->handle($this->property, $asOf);

    expect($metrics['audited_page_count'])->toBe(2)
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
    ScanPage::factory()->scanned()->create([
        'agency_id' => $this->agency->id,
        'scan_id' => $scan->id,
        'created_at' => $asOf->subDay(),
        'updated_at' => $asOf->subDay(),
    ]);

    Issue::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'severity' => IssueSeverity::Critical,
        'status' => IssueStatus::Open,
        'wcag_criteria' => null,
        'first_detected_at' => $asOf->subDay(),
        'created_at' => $asOf->subDay(),
        'risk_weight' => 50,
    ]);

    $metrics = $this->calculator->handle($this->property, $asOf);

    expect($metrics['audited_page_count'])->toBe(1)
        ->and($metrics['risk_index'])->toBe(44)
        ->and($metrics['risk_band'])->toBe('Moderate');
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
    ScanPage::factory()->scanned()->create([
        'agency_id' => $this->agency->id,
        'scan_id' => $scan->id,
        'created_at' => $asOf->subDay(),
        'updated_at' => $asOf->subDay(),
    ]);
    Issue::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'status' => IssueStatus::Ignored,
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
